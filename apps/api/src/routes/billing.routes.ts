import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { Invoice } from '../models/Invoice.js';
import { InsuranceClaim } from '../models/InsuranceClaim.js';
import { recordAudit } from '../utils/audit.js';

export const billingRouter = Router();

const createInvoiceSchema = z.object({
  patientId: z.string().min(10),
  departmentName: z.string().min(2).default('General'),
  items: z
    .array(
      z.object({
        category: z.enum(['CONSULTATION', 'BED', 'LAB', 'PHARMACY', 'PROCEDURE']),
        description: z.string().min(2),
        qty: z.number().int().min(1),
        unitPriceMinor: z.number().int().min(0),
      })
    )
    .min(1),
  discountMinor: z.number().int().min(0).default(0),
  taxPct: z.number().min(0).max(30).default(5),
});

const paySchema = z.object({
  method: z.enum(['CASH', 'CARD', 'UPI', 'INSURANCE', 'ONLINE_GATEWAY']),
  amountMinor: z.number().int().min(1),
  referenceId: z.string().min(2).optional(),
});

const claimStatusSchema = z.object({
  status: z.enum(['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'SETTLED']),
  approvedMinor: z.number().int().min(0).optional(),
  remarks: z.string().optional(),
});

billingRouter.get(
  '/invoices',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.user?.role === 'PATIENT' && req.user.patientId) {
      filter.patientId = req.user.patientId;
    }
    if (req.query.status) filter.status = req.query.status;

    const invoices = await Invoice.find(filter)
      .populate('patientId', 'mrn fullName phone insurance')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ data: invoices });
  })
);

billingRouter.post(
  '/invoices',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  validateBody(createInvoiceSchema),
  asyncHandler(async (req, res) => {
    const items = req.body.items.map(
      (i: { category: string; description: string; qty: number; unitPriceMinor: number }) => ({
        ...i,
        totalMinor: i.qty * i.unitPriceMinor,
      })
    );
    const subtotalMinor = items.reduce((sum: number, i: { totalMinor: number }) => sum + i.totalMinor, 0);
    const taxMinor = Math.round((subtotalMinor * req.body.taxPct) / 100);
    const totalMinor = Math.max(0, subtotalMinor + taxMinor - req.body.discountMinor);

    const count = await Invoice.countDocuments();
    const invoiceNumber = `INV-${String(5001 + count).padStart(5, '0')}`;
    const dueDate = new Date(Date.now() + 7 * 86400_000);

    const invoice = await Invoice.create({
      invoiceNumber,
      patientId: req.body.patientId,
      departmentName: req.body.departmentName,
      items,
      subtotalMinor,
      taxMinor,
      discountMinor: req.body.discountMinor,
      totalMinor,
      paidMinor: 0,
      status: 'UNPAID',
      dueDate,
    });

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Billing',
      actorRole: req.user?.role ?? 'BILLING',
      action: 'CREATE_INVOICE',
      entityType: 'Invoice',
      entityId: String(invoice._id),
      summary: `Generated ${invoiceNumber} for INR ${(totalMinor / 100).toFixed(2)}`,
    });

    res.status(201).json({ data: invoice });
  })
);

billingRouter.post(
  '/invoices/:id/pay',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST', 'PATIENT'),
  validateBody(paySchema),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) throw new ApiError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');

    if (req.user?.role === 'PATIENT' && String(invoice.patientId) !== req.user.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Cannot pay another patient invoice');
    }

    const remaining = Math.max(0, invoice.totalMinor - invoice.paidMinor);
    if (remaining === 0) {
      throw new ApiError(409, 'ALREADY_PAID', 'Invoice is already settled');
    }

    const appliedMinor = Math.min(remaining, req.body.amountMinor);
    const referenceId = req.body.referenceId || `TXN-${Date.now().toString(36).toUpperCase()}`;

    invoice.payments.push({
      method: req.body.method,
      amountMinor: appliedMinor,
      referenceId,
      paidAt: new Date(),
      recordedByName: req.user?.fullName ?? 'Billing Desk',
    });
    invoice.paidMinor += appliedMinor;
    invoice.status = invoice.paidMinor >= invoice.totalMinor ? 'PAID' : 'PARTIAL';
    await invoice.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Billing',
      actorRole: req.user?.role ?? 'BILLING',
      action: 'RECORD_PAYMENT',
      entityType: 'Invoice',
      entityId: String(invoice._id),
      summary: `Payment ${referenceId} of INR ${(appliedMinor / 100).toFixed(2)} on ${invoice.invoiceNumber}`,
    });

    res.json({ data: invoice });
  })
);

billingRouter.get(
  '/claims',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  asyncHandler(async (_req, res) => {
    const claims = await InsuranceClaim.find()
      .populate('patientId', 'mrn fullName')
      .populate('invoiceId', 'invoiceNumber totalMinor status')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ data: claims });
  })
);

billingRouter.patch(
  '/claims/:id',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  validateBody(claimStatusSchema),
  asyncHandler(async (req, res) => {
    const claim = await InsuranceClaim.findById(req.params.id);
    if (!claim) throw new ApiError(404, 'CLAIM_NOT_FOUND', 'Insurance claim not found');

    claim.status = req.body.status;
    if (req.body.approvedMinor !== undefined) claim.approvedMinor = req.body.approvedMinor;
    if (req.body.remarks !== undefined) claim.remarks = req.body.remarks;
    await claim.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Billing',
      actorRole: req.user?.role ?? 'BILLING',
      action: 'UPDATE_INSURANCE_CLAIM',
      entityType: 'InsuranceClaim',
      entityId: String(claim._id),
      summary: `Claim ${claim.claimNumber} updated to ${claim.status}`,
    });

    res.json({ data: claim });
  })
);
