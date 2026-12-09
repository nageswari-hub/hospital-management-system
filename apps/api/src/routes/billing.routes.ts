
import { Router } from 'express';
import { AuditLog } from '../models/AuditLog.js';
import { BillingSettings } from '../models/BillingSettings.js';
import { BillingNotification } from '../models/BillingNotification.js';
import { filterAndPaginateNotifications } from '../utils/billingNotifications.js';
import { generateReceiptPdfBuffer } from '../utils/invoicePdf.js';
import {
  computeBillingOverview,
  filterAndPaginateTransactions,
  validatePaymentAmount,
  validateRefundAmount,
} from '../utils/billingMetrics.js';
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
  method: z.enum(['CASH', 'CARD', 'DEBIT_CARD', 'CREDIT_CARD', 'UPI', 'INSURANCE', 'ONLINE_GATEWAY']),
  amountMinor: z.number().int().min(1),
  referenceId: z.string().trim().min(2).optional(),
  notes: z.string().trim().max(300).optional(),
});

const refundSchema = z.object({
  amountMinor: z.number().int().min(1),
  reason: z.string().trim().min(3, 'Refund reason is required').max(300),
});

const claimStatusSchema = z.object({
  status: z.enum(['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'SETTLED']),
  approvedMinor: z.number().int().min(0).optional(),
  remarks: z.string().optional(),
});

const overviewQuerySchema = z.object({
  txSearch: z.string().max(100).optional(),
  txMethod: z.enum(['ALL', 'CASH', 'CARD', 'UPI', 'INSURANCE', 'ONLINE_GATEWAY']).optional(),
  txStatus: z.enum(['ALL', 'COMPLETED', 'REFUNDED']).optional(),
  txPage: z.coerce.number().int().min(1).default(1),
  txLimit: z.coerce.number().int().min(1).max(50).default(8),
});

// Billing overview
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
      Invoice.find()
        .populate('patientId', 'fullName mrn')
        .sort({ createdAt: -1 })
        .lean(),
      InsuranceClaim.find().select('status claimedMinor approvedMinor').lean(),
    ]);

    const normalizedInvoices = invoices.map((inv) => {
      const patient = inv.patientId as unknown as {
        fullName?: string;
        mrn?: string;
      } | null;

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

// Billing settings schema
const updateSettingsSchema = z.object({
  hospitalName: z.string().trim().min(2),
  hospitalAddress: z.string().trim().min(3),
  contactEmail: z.string().email(),
  contactPhone: z.string().trim().min(7),
  taxEnabled: z.boolean(),
  defaultTaxPct: z.number().min(0).max(30),
  invoicePrefix: z.string().trim().min(2).max(10),
  nextSequenceNumber: z.number().int().min(1),
  defaultDueDays: z.number().int().min(1).max(90),
  currency: z.enum(['INR', 'USD', 'EUR']).default('INR'),
  enabledPaymentMethods: z.array(z.string()).min(1),
});

// Get billing settings
billingRouter.get(
  '/settings',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  asyncHandler(async (_req, res) => {
    let settings: Record<string, unknown> | null =
      await BillingSettings.findOne({ key: 'DEFAULT' }).lean();

    if (!settings) {
      settings = (await BillingSettings.create({ key: 'DEFAULT' }))
        .toObject() as unknown as Record<string, unknown>;
    }

    res.json({
      data: {
        ...settings,
        gatewayConfigured: Boolean(process.env.PAYMENT_GATEWAY_KEY),
      },
    });
  })
);

// Update billing settings
billingRouter.put(
  '/settings',
  authenticate,
  requireRoles('ADMIN'),
  validateBody(updateSettingsSchema),
  asyncHandler(async (req, res) => {
    const actor = req.user?.fullName ?? 'Admin';

    const settings = await BillingSettings.findOneAndUpdate(
      { key: 'DEFAULT' },
      { ...req.body, updatedByName: actor },
      { new: true, upsert: true }
    );

    await recordAudit({
      actorId: req.user?.userId,
      actorName: actor,
      actorRole: req.user?.role ?? 'ADMIN',
      action: 'UPDATE_BILLING_SETTINGS',
      entityType: 'BillingSettings',
      entityId: String(settings._id),
      summary: `Updated billing settings (prefix: ${settings.invoicePrefix}, tax: ${settings.taxEnabled ? `${settings.defaultTaxPct}%` : 'disabled'})`,
    });

    res.json({ data: settings });
  })
);

// Billing notification preferences
const notificationPrefs = {
  inApp: true,
  email: false,
  sms: false,
  categories: ['INVOICE', 'PAYMENT', 'REFUND', 'CLAIM', 'REMINDER'],
  dueReminderDays: 7,
};

// Get notifications
billingRouter.get(
  '/notifications',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const all = await BillingNotification.find({ archived: false })
      .sort({ createdAt: -1 })
      .lean();

    const result = filterAndPaginateNotifications(all, {
      search: req.query.q ? String(req.query.q) : undefined,
      category: req.query.category ? String(req.query.category) : 'ALL',
      read: req.query.read ? String(req.query.read) : 'ALL',
      page: Number(req.query.page ?? 1) || 1,
      limit: Number(req.query.limit ?? 10) || 10,
    });

    res.json({ data: result });
  })
);

// Mark notification as read
billingRouter.patch(
  '/notifications/:id/read',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const read = typeof req.body?.read === 'boolean' ? req.body.read : true;

    const notif = await BillingNotification.findByIdAndUpdate(
      req.params.id,
      { read },
      { new: true }
    );

    if (!notif) {
      throw new ApiError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
    }

    res.json({ data: notif });
  })
);

// Mark all notifications as read
billingRouter.post(
  '/notifications/mark-all-read',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (_req, res) => {
    await BillingNotification.updateMany(
      { archived: false, read: false },
      { read: true }
    );

    res.json({ data: { updated: true } });
  })
);

// Archive notification
billingRouter.delete(
  '/notifications/:id',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const notif = await BillingNotification.findByIdAndUpdate(
      req.params.id,
      { archived: true },
      { new: true }
    );

    if (!notif) {
      throw new ApiError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
    }

    res.json({ data: { archived: true } });
  })
);

// Get audit logs
billingRouter.get(
  '/audit-logs',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  asyncHandler(async (_req, res) => {
    const logs = await AuditLog.find({
      entityType: {
        $in: ['Invoice', 'InsuranceClaim', 'InsuranceProvider', 'BillingSettings'],
      },
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ data: logs });
  })
);

// Get notification preferences
billingRouter.get(
  '/notifications/preferences',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (_req, res) => {
    res.json({
      data: {
        ...notificationPrefs,
        providersConfigured: {
          email: Boolean(process.env.SMTP_HOST),
          sms: Boolean(process.env.SMS_API_KEY),
        },
      },
    });
  })
);

// Update notification preferences
billingRouter.put(
  '/notifications/preferences',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  asyncHandler(async (req, res) => {
    if (typeof req.body?.inApp === 'boolean') {
      notificationPrefs.inApp = req.body.inApp;
    }

    if (typeof req.body?.email === 'boolean') {
      notificationPrefs.email = req.body.email;
    }

    if (typeof req.body?.sms === 'boolean') {
      notificationPrefs.sms = req.body.sms;
    }

    if (Array.isArray(req.body?.categories)) {
      notificationPrefs.categories = req.body.categories;
    }

    if (typeof req.body?.dueReminderDays === 'number') {
      notificationPrefs.dueReminderDays = req.body.dueReminderDays;
    }

    res.json({ data: notificationPrefs });
  })
);

// Get invoices
billingRouter.get(
  '/invoices',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};

    if (req.user?.role === 'PATIENT' && req.user.patientId) {
      filter.patientId = req.user.patientId;
    }

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const invoices = await Invoice.find(filter)
      .populate('patientId', 'mrn fullName phone insurance')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ data: invoices });
  })
);

// Create invoice
billingRouter.post(
  '/invoices',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  validateBody(createInvoiceSchema),
  asyncHandler(async (req, res) => {
    const items = req.body.items.map(
      (i: {
        category: string;
        description: string;
        qty: number;
        unitPriceMinor: number;
      }) => ({
        ...i,
        totalMinor: i.qty * i.unitPriceMinor,
      })
    );

    const subtotalMinor = items.reduce(
      (sum: number, i: { totalMinor: number }) => sum + i.totalMinor,
      0
    );

    const taxMinor = Math.round((subtotalMinor * req.body.taxPct) / 100);
    const totalMinor = Math.max(
      0,
      subtotalMinor + taxMinor - req.body.discountMinor
    );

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

// Record payment
billingRouter.post(
  '/invoices/:id/pay',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST', 'PATIENT'),
  validateBody(paySchema),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.params.id);

    if (!invoice) {
      throw new ApiError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    }

    if (
      req.user?.role === 'PATIENT' &&
      String(invoice.patientId) !== req.user.patientId
    ) {
      throw new ApiError(403, 'FORBIDDEN', 'Cannot pay another patient invoice');
    }

    const remaining = Math.max(0, invoice.totalMinor - invoice.paidMinor);
    const amountCheck = validatePaymentAmount(remaining, req.body.amountMinor);

    if (!amountCheck.valid) {
      throw new ApiError(
        remaining === 0 ? 409 : 400,
        remaining === 0 ? 'ALREADY_PAID' : 'INVALID_PAYMENT_AMOUNT',
        amountCheck.reason ?? 'Invalid payment'
      );
    }

    const referenceId =
      req.body.referenceId || `TXN-${Date.now().toString(36).toUpperCase()}`;

    const duplicate = invoice.payments.some(
      (p) => p.referenceId === referenceId
    );

    if (duplicate) {
      throw new ApiError(
        409,
        'DUPLICATE_TRANSACTION',
        `Transaction reference ${referenceId} already exists on this invoice`
      );
    }

    const receiptNumber = `RCP-${Date.now().toString(36).toUpperCase()}`;
    const appliedMinor = req.body.amountMinor;

    invoice.payments.push({
      method: req.body.method,
      amountMinor: appliedMinor,
      referenceId,
      receiptNumber,
      status: 'SUCCESS',
      paidAt: new Date(),
      recordedByName: req.user?.fullName ?? 'Billing Desk',
      notes: req.body.notes,
    });

    invoice.paidMinor += appliedMinor;
    invoice.status =
      invoice.paidMinor >= invoice.totalMinor ? 'PAID' : 'PARTIAL';

    await invoice.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Billing',
      actorRole: req.user?.role ?? 'BILLING',
      action: 'RECORD_PAYMENT',
      entityType: 'Invoice',
      entityId: String(invoice._id),
      summary: `Payment ${referenceId} (${receiptNumber}) of INR ${(appliedMinor / 100).toFixed(2)} on ${invoice.invoiceNumber}`,
    });

    res.json({ data: invoice });
  })
);

// Download payment receipt PDF
billingRouter.get(
  '/invoices/:id/payments/:referenceId/receipt/pdf',
  authenticate,
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.params.id)
      .populate('patientId', 'mrn fullName')
      .lean();

    if (!invoice) {
      throw new ApiError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    }

    const patient = invoice.patientId as unknown as {
      _id?: unknown;
      fullName?: string;
      mrn?: string;
    } | null;

    if (
      req.user?.role === 'PATIENT' &&
      String(patient?._id) !== req.user.patientId
    ) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Cannot download another patient receipt'
      );
    }

    const payment = invoice.payments.find(
      (p) => p.referenceId === req.params.referenceId
    );

    if (!payment) {
      throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment transaction not found');
    }

    const pdf = generateReceiptPdfBuffer({
      receiptNumber: payment.receiptNumber || `RCP-${payment.referenceId}`,
      referenceId: payment.referenceId,
      invoiceNumber: invoice.invoiceNumber,
      patientName: patient?.fullName ?? 'Unknown Patient',
      patientMrn: patient?.mrn ?? 'N/A',
      method: payment.method,
      amountMinor: payment.amountMinor,
      paidAt: new Date(payment.paidAt).toISOString(),
      recordedByName: payment.recordedByName,
      notes: payment.notes,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${payment.referenceId}-receipt.pdf"`
    );

    res.send(pdf);
  })
);

// Refund payment
billingRouter.post(
  '/invoices/:id/payments/:referenceId/refund',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  validateBody(refundSchema),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.params.id);

    if (!invoice) {
      throw new ApiError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    }

    const payment = invoice.payments.find(
      (p) => p.referenceId === req.params.referenceId
    );

    if (!payment) {
      throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment transaction not found');
    }

    const check = validateRefundAmount(
      payment.amountMinor,
      payment.refundedMinor ?? 0,
      req.body.amountMinor
    );

    if (!check.valid) {
      throw new ApiError(
        400,
        'INVALID_REFUND_AMOUNT',
        check.reason ?? 'Invalid refund amount'
      );
    }

    const nextRefunded =
      (payment.refundedMinor ?? 0) + req.body.amountMinor;

    payment.refundedMinor = nextRefunded;
    payment.refundReason = req.body.reason;
    payment.refundedAt = new Date();
    payment.refundedByName = req.user?.fullName ?? 'Billing';

    if (nextRefunded >= payment.amountMinor) {
      payment.status = 'REFUNDED';
    }

    invoice.paidMinor = Math.max(
      0,
      invoice.paidMinor - req.body.amountMinor
    );

    invoice.status =
      invoice.paidMinor === 0
        ? 'REFUNDED'
        : invoice.paidMinor >= invoice.totalMinor
          ? 'PAID'
          : 'PARTIAL';

    await invoice.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Billing',
      actorRole: req.user?.role ?? 'BILLING',
      action: 'REFUND_PAYMENT',
      entityType: 'Invoice',
      entityId: String(invoice._id),
      summary: `Refunded INR ${(req.body.amountMinor / 100).toFixed(2)} for ${payment.referenceId} on ${invoice.invoiceNumber}: ${req.body.reason}`,
    });

    res.json({ data: invoice });
  })
);

// Verify payment
billingRouter.post(
  '/invoices/:id/payments/:referenceId/verify',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.params.id);

    if (!invoice) {
      throw new ApiError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    }

    const payment = invoice.payments.find(
      (p) => p.referenceId === req.params.referenceId
    );

    if (!payment) {
      throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment transaction not found');
    }

    payment.verifiedAt = new Date();
    payment.verifiedByName = req.user?.fullName ?? 'Billing';

    await invoice.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Billing',
      actorRole: req.user?.role ?? 'BILLING',
      action: 'VERIFY_PAYMENT',
      entityType: 'Invoice',
      entityId: String(invoice._id),
      summary: `Verified transaction ${payment.referenceId} on ${invoice.invoiceNumber}`,
    });

    res.json({ data: invoice });
  })
);

// Get insurance claims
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

// Update insurance claim
billingRouter.patch(
  '/claims/:id',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  validateBody(claimStatusSchema),
  asyncHandler(async (req, res) => {
    const claim = await InsuranceClaim.findById(req.params.id);

    if (!claim) {
      throw new ApiError(404, 'CLAIM_NOT_FOUND', 'Insurance claim not found');
    }

    claim.status = req.body.status;

    if (req.body.approvedMinor !== undefined) {
      claim.approvedMinor = req.body.approvedMinor;
    }

    if (req.body.remarks !== undefined) {
      claim.remarks = req.body.remarks;
    }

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
