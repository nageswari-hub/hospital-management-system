import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { Invoice } from '../models/Invoice.js';
import { InsuranceClaim } from '../models/InsuranceClaim.js';
import { recordAudit } from '../utils/audit.js';
import {
  calculateInvoiceTotals,
  computeBillingOverview,
  filterAndPaginateTransactions,
} from '../utils/billingMetrics.js';

export const billingRouter = Router();

const invoiceItemSchema = z.object({
  category: z.enum(['CONSULTATION', 'BED', 'LAB', 'PHARMACY', 'PROCEDURE', 'EMERGENCY']),
  description: z.string().trim().min(2),
  qty: z.number().int().min(1),
  unitPriceMinor: z.number().int().min(0),
});

const createInvoiceSchema = z.object({
  patientId: z.string().min(10),
  departmentName: z.string().trim().min(2).default('General'),
  items: z.array(invoiceItemSchema).min(1),
  discountType: z.enum(['FIXED', 'PERCENT']).default('FIXED'),
  discountValue: z.number().min(0).default(0),
  discountMinor: z.number().int().min(0).optional(),
  taxPct: z.number().min(0).max(30).default(5),
  dueDate: z.string().optional(),
  notes: z.string().trim().max(500).optional(),
});

const editInvoiceSchema = z.object({
  departmentName: z.string().trim().min(2).optional(),
  items: z.array(invoiceItemSchema).min(1).optional(),
  discountType: z.enum(['FIXED', 'PERCENT']).default('FIXED'),
  discountValue: z.number().min(0).default(0),
  taxPct: z.number().min(0).max(30).default(5),
  dueDate: z.string().optional(),
  notes: z.string().trim().max(500).optional(),
});

const cancelInvoiceSchema = z.object({
  reason: z.string().trim().min(3, 'Cancellation reason must be at least 3 characters').max(500),
});

const overviewQuerySchema = z.object({
  txSearch: z.string().max(100).optional(),
  txMethod: z.enum(['ALL', 'CASH', 'CARD', 'UPI', 'INSURANCE', 'ONLINE_GATEWAY']).optional(),
  txStatus: z.enum(['ALL', 'COMPLETED', 'REFUNDED']).optional(),
  txPage: z.coerce.number().int().min(1).default(1),
  txLimit: z.coerce.number().int().min(1).max(50).default(8),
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
  '/overview',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const parsed = overviewQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new ApiError(400, 'INVALID_QUERY', 'Invalid billing overview query parameters');
    }
    const q = parsed.data;

    const [invoices, claims] = await Promise.all([
      Invoice.find().populate('patientId', 'fullName mrn').sort({ createdAt: -1 }).lean(),
      InsuranceClaim.find().select('status claimedMinor approvedMinor').lean(),
    ]);

    const normalizedInvoices = invoices.map((inv) => {
      const patient = inv.patientId as unknown as { fullName?: string; mrn?: string } | null;
      return {
        _id: String(inv._id),
        invoiceNumber: inv.invoiceNumber,
        patientName: patient?.fullName ?? 'Unknown Patient',
        departmentName: inv.departmentName,
        totalMinor: inv.totalMinor,
        paidMinor: inv.paidMinor,
        status: inv.status,
        dueDate: inv.dueDate,
        createdAt: (inv as unknown as { createdAt?: Date }).createdAt ?? inv.dueDate,
        payments: inv.payments ?? [],
      };
    });

    const computed = computeBillingOverview(normalizedInvoices, claims);
    const transactions = filterAndPaginateTransactions(computed.transactions, {
      search: q.txSearch,
      method: q.txMethod,
      status: q.txStatus,
      page: q.txPage,
      limit: q.txLimit,
    });

    const recentInvoices = normalizedInvoices.slice(0, 10).map((inv) => {
      const balanceMinor = Math.max(0, inv.totalMinor - inv.paidMinor);
      const isOverdue =
        inv.status !== 'PAID' &&
        inv.status !== 'REFUNDED' &&
        inv.status !== 'CANCELLED' &&
        new Date(inv.dueDate) < new Date();
      return {
        _id: inv._id,
        invoiceNumber: inv.invoiceNumber,
        patientName: inv.patientName,
        departmentName: inv.departmentName,
        invoiceDate: inv.createdAt,
        dueDate: inv.dueDate,
        totalMinor: inv.totalMinor,
        paidMinor: inv.paidMinor,
        balanceMinor,
        status: isOverdue ? 'OVERDUE' : inv.status,
      };
    });

    res.json({
      data: {
        kpis: computed.kpis,
        charts: computed.charts,
        transactions,
        recentInvoices,
      },
    });
  })
);

billingRouter.get(
  '/invoices',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.user?.role === 'PATIENT' && req.user.patientId) {
      filter.patientId = req.user.patientId;
    } else if (req.query.patientId) {
      filter.patientId = String(req.query.patientId);
    }
    if (req.query.status && req.query.status !== 'ALL') {
      filter.status = String(req.query.status);
    }

    const sortBy = String(req.query.sortBy ?? 'createdAt');
    const sortDir = String(req.query.sortDir ?? 'desc') === 'asc' ? 1 : -1;
    const sortField = ['createdAt', 'totalMinor', 'dueDate'].includes(sortBy) ? sortBy : 'createdAt';

    let invoices = await Invoice.find(filter)
      .populate('patientId', 'mrn fullName phone insurance')
      .sort({ [sortField]: sortDir })
      .lean();

    const q = String(req.query.q ?? '').trim().toLowerCase();
    if (q) {
      invoices = invoices.filter((inv) => {
        const patient = inv.patientId as unknown as { fullName?: string; mrn?: string } | null;
        const hay = `${inv.invoiceNumber} ${patient?.fullName ?? ''} ${patient?.mrn ?? ''} ${inv.departmentName}`.toLowerCase();
        return hay.includes(q);
      });
    }

    res.json({ data: invoices });
  })
);

billingRouter.post(
  '/invoices',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  validateBody(createInvoiceSchema),
  asyncHandler(async (req, res) => {
    const discountType = req.body.discountMinor !== undefined ? 'FIXED' : req.body.discountType;
    const discountValue = req.body.discountMinor !== undefined ? req.body.discountMinor : req.body.discountValue;
    const { items, subtotalMinor, discountMinor, taxMinor, totalMinor } = calculateInvoiceTotals(
      req.body.items,
      discountType,
      discountValue,
      req.body.taxPct
    );

    const latest = await Invoice.findOne().sort({ invoiceNumber: -1 }).select('invoiceNumber').lean();
    const lastNum = latest?.invoiceNumber ? parseInt(latest.invoiceNumber.replace(/\D/g, ''), 10) : 5000;
    const nextNum = Number.isFinite(lastNum) && lastNum >= 5000 ? lastNum + 1 : 5001;
    const invoiceNumber = `INV-${String(nextNum).padStart(5, '0')}`;
    const dueDate = req.body.dueDate ? new Date(req.body.dueDate) : new Date(Date.now() + 7 * 86400_000);

    const invoice = await Invoice.create({
      invoiceNumber,
      patientId: req.body.patientId,
      departmentName: req.body.departmentName,
      items,
      subtotalMinor,
      taxMinor,
      discountMinor,
      totalMinor,
      paidMinor: 0,
      status: 'UNPAID',
      dueDate,
      notes: req.body.notes,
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

billingRouter.patch(
  '/invoices/:id',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  validateBody(editInvoiceSchema),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) throw new ApiError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');

    if (invoice.status === 'PAID' || invoice.status === 'REFUNDED' || invoice.status === 'CANCELLED') {
      throw new ApiError(409, 'INVOICE_NOT_EDITABLE', `Cannot edit invoice with status ${invoice.status}`);
    }

    const prevTotalMinor = invoice.totalMinor;
    const prevDept = invoice.departmentName;

    const nextItems = req.body.items ?? invoice.items;
    const { items, subtotalMinor, discountMinor, taxMinor, totalMinor } = calculateInvoiceTotals(
      nextItems,
      req.body.discountType,
      req.body.discountValue,
      req.body.taxPct
    );

    if (totalMinor < invoice.paidMinor) {
      throw new ApiError(400, 'INVALID_TOTAL', 'Updated total cannot be less than amount already paid');
    }

    invoice.items = items;
    invoice.subtotalMinor = subtotalMinor;
    invoice.discountMinor = discountMinor;
    invoice.taxMinor = taxMinor;
    invoice.totalMinor = totalMinor;
    if (req.body.departmentName) invoice.departmentName = req.body.departmentName;
    if (req.body.dueDate) invoice.dueDate = new Date(req.body.dueDate);
    if (req.body.notes !== undefined) invoice.notes = req.body.notes;
    invoice.status = invoice.paidMinor >= invoice.totalMinor ? 'PAID' : invoice.paidMinor > 0 ? 'PARTIAL' : 'UNPAID';
    invoice.updatedByName = req.user?.fullName ?? 'Billing';
    await invoice.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Billing',
      actorRole: req.user?.role ?? 'BILLING',
      action: 'EDIT_INVOICE',
      entityType: 'Invoice',
      entityId: String(invoice._id),
      summary: `Edited ${invoice.invoiceNumber}: total INR ${(prevTotalMinor / 100).toFixed(2)} -> ${(totalMinor / 100).toFixed(2)}, dept ${prevDept} -> ${invoice.departmentName}`,
    });

    res.json({ data: invoice });
  })
);

billingRouter.post(
  '/invoices/:id/cancel',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  validateBody(cancelInvoiceSchema),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) throw new ApiError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');

    if (invoice.status === 'PAID' || invoice.status === 'REFUNDED' || invoice.status === 'CANCELLED') {
      throw new ApiError(409, 'INVOICE_NOT_CANCELLABLE', `Cannot cancel invoice with status ${invoice.status}`);
    }
    if (invoice.paidMinor > 0) {
      throw new ApiError(409, 'INVOICE_HAS_PAYMENTS', 'Cannot cancel invoice with recorded payments');
    }

    invoice.status = 'CANCELLED';
    invoice.cancelledReason = req.body.reason;
    invoice.cancelledByName = req.user?.fullName ?? 'Billing';
    invoice.cancelledAt = new Date();
    await invoice.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Billing',
      actorRole: req.user?.role ?? 'BILLING',
      action: 'CANCEL_INVOICE',
      entityType: 'Invoice',
      entityId: String(invoice._id),
      summary: `Cancelled ${invoice.invoiceNumber}: ${req.body.reason}`,
    });

    res.json({ data: invoice });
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
