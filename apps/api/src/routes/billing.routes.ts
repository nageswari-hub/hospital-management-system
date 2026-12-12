import { Router } from 'express';
import { AuditLog } from '../models/AuditLog.js';
import { BillingNotification } from '../models/BillingNotification.js';
import { BillingSettings } from '../models/BillingSettings.js';
import { InsuranceClaim } from '../models/InsuranceClaim.js';
import { InsuranceProvider } from '../models/InsuranceProvider.js';
import { Invoice } from '../models/Invoice.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import {
  calculateInvoiceTotals,
  canTransitionClaimStatus,
  computeBillingOverview,
  computeClaimsDashboardMetrics,
  computeFinancialAnalytics,
  filterAndPaginateTransactions,
  generateFinancialReportCsv,
  validateClaimDocument,
  validatePaymentAmount,
  validateRefundAmount,
} from '../utils/billingMetrics.js';
import {
  filterAndPaginateNotifications,
} from '../utils/billingNotifications.js';
import { recordAudit } from '../utils/audit.js';
import { generateReceiptPdfBuffer } from '../utils/invoicePdf.js';
import { z } from 'zod';

export const billingRouter = Router();

const invoiceItemSchema = z.object({
  category: z.enum([
    'CONSULTATION',
    'BED',
    'LAB',
    'PHARMACY',
    'PROCEDURE',
    'EMERGENCY',
  ]),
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

const createProviderSchema = z.object({
  name: z.string().trim().min(2),
  code: z.string().trim().min(2).max(20),
  contactPerson: z.string().trim().optional(),
  email: z.string().email(),
  phone: z.string().trim().min(7),
  address: z.string().trim().optional(),
  supportedPolicyTypes: z.array(z.string()).optional(),
});

const createClaimSchema = z.object({
  patientId: z.string().min(10),
  invoiceId: z.string().min(10),
  providerName: z.string().trim().min(2),
  policyNumber: z.string().trim().min(2),
  claimedMinor: z.number().int().min(1),
  treatmentDetails: z.string().trim().max(500).optional(),
  remarks: z.string().trim().max(500).optional(),
  status: z.enum(['DRAFT', 'SUBMITTED']).default('SUBMITTED'),
});

const claimStatusSchema = z.object({
  status: z.enum([
    'DRAFT',
    'SUBMITTED',
    'UNDER_REVIEW',
    'APPROVED',
    'PARTIALLY_APPROVED',
    'REJECTED',
    'SETTLED',
  ]),
  approvedMinor: z.number().int().min(0).optional(),
  rejectionReason: z.string().trim().max(500).optional(),
  remarks: z.string().trim().max(500).optional(),
});

const settleClaimSchema = z.object({
  settledMinor: z.number().int().min(1),
  settlementReference: z.string().trim().min(2),
  paymentReference: z.string().trim().optional(),
});

const uploadDocSchema = z.object({
  name: z.string().trim().min(1),
  category: z.string().trim().min(2),
  mimeType: z.string().trim().min(3),
  sizeBytes: z.number().int().min(1),
});

const paySchema = z.object({
  method: z.enum([
    'CASH',
    'CARD',
    'DEBIT_CARD',
    'CREDIT_CARD',
    'UPI',
    'INSURANCE',
    'ONLINE_GATEWAY',
  ]),
  amountMinor: z.number().int().min(1),
  referenceId: z.string().trim().min(2).optional(),
  notes: z.string().trim().max(300).optional(),
});

const refundSchema = z.object({
  amountMinor: z.number().int().min(1),
  reason: z.string().trim().min(3, 'Refund reason is required').max(300),
});

const overviewQuerySchema = z.object({
  txSearch: z.string().max(100).optional(),
  txMethod: z
    .enum(['ALL', 'CASH', 'CARD', 'UPI', 'INSURANCE', 'ONLINE_GATEWAY'])
    .optional(),
  txStatus: z.enum(['ALL', 'COMPLETED', 'REFUNDED']).optional(),
  txPage: z.coerce.number().int().min(1).default(1),
  txLimit: z.coerce.number().int().min(1).max(50).default(8),
});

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

const analyticsQuerySchema = z.object({
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  format: z.enum(['pdf', 'csv', 'excel']).optional(),
});

const notificationPrefs = {
  inApp: true,
  email: false,
  sms: false,
  categories: ['INVOICE', 'PAYMENT', 'REFUND', 'CLAIM', 'REMINDER'],
  dueReminderDays: 7,
};

billingRouter.get(
  '/providers',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (_req, res) => {
    const providers = await InsuranceProvider.find().sort({ name: 1 }).lean();
    res.json({ data: providers });
  })
);

billingRouter.post(
  '/providers',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  validateBody(createProviderSchema),
  asyncHandler(async (req, res) => {
    const provider = await InsuranceProvider.create(req.body);

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Billing',
      actorRole: req.user?.role ?? 'BILLING',
      action: 'CREATE_INSURANCE_PROVIDER',
      entityType: 'InsuranceProvider',
      entityId: String(provider._id),
      summary: `Added insurance provider ${provider.name} (${provider.code})`,
    });

    res.status(201).json({ data: provider });
  })
);

billingRouter.patch(
  '/providers/:id',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  asyncHandler(async (req, res) => {
    const provider = await InsuranceProvider.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    if (!provider) {
      throw new ApiError(404, 'PROVIDER_NOT_FOUND', 'Insurance provider not found');
    }

    res.json({ data: provider });
  })
);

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
      InsuranceClaim.find()
        .select('status claimedMinor approvedMinor')
        .lean(),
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
        createdAt:
          (inv as unknown as { createdAt?: Date }).createdAt ?? inv.dueDate,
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
      summary: `Updated billing settings (prefix: ${settings.invoicePrefix}, tax: ${
        settings.taxEnabled ? `${settings.defaultTaxPct}%` : 'disabled'
      })`,
    });

    res.json({ data: settings });
  })
);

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

billingRouter.patch(
  '/notifications/:id/read',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const read = typeof req.body?.read === 'boolean' ? req.body.read : true;
    const notification = await BillingNotification.findByIdAndUpdate(
      req.params.id,
      { read },
      { new: true }
    );

    if (!notification) {
      throw new ApiError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
    }

    res.json({ data: notification });
  })
);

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

billingRouter.delete(
  '/notifications/:id',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const notification = await BillingNotification.findByIdAndUpdate(
      req.params.id,
      { archived: true },
      { new: true }
    );

    if (!notification) {
      throw new ApiError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
    }

    res.json({ data: { archived: true } });
  })
);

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

billingRouter.get(
  '/analytics',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  asyncHandler(async (req, res) => {
    const parsed = analyticsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new ApiError(400, 'INVALID_QUERY', 'Invalid analytics query parameters');
    }

    const dateFrom = parsed.data.dateFrom
      ? new Date(parsed.data.dateFrom)
      : undefined;
    const dateTo = parsed.data.dateTo
      ? new Date(parsed.data.dateTo)
      : undefined;

    if (dateFrom && Number.isNaN(dateFrom.getTime())) {
      throw new ApiError(400, 'INVALID_QUERY', 'Invalid dateFrom value');
    }
    if (dateTo && Number.isNaN(dateTo.getTime())) {
      throw new ApiError(400, 'INVALID_QUERY', 'Invalid dateTo value');
    }
    if (dateTo) dateTo.setHours(23, 59, 59, 999);

    const [invoices, claims] = await Promise.all([
      Invoice.find().populate('patientId', 'fullName mrn').lean(),
      InsuranceClaim.find()
        .select('status claimedMinor approvedMinor settledMinor createdAt')
        .lean(),
    ]);

    const normalized = invoices.map((inv) => {
      const patient = inv.patientId as unknown as {
        fullName?: string;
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
        createdAt:
          (inv as unknown as { createdAt?: Date }).createdAt ?? inv.dueDate,
        payments: inv.payments ?? [],
        items: inv.items ?? [],
      };
    });

    const analytics = computeFinancialAnalytics(normalized, claims, {
      dateFrom,
      dateTo,
    });

    res.json({ data: analytics });
  })
);

billingRouter.get(
  '/analytics/export',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  asyncHandler(async (req, res) => {
    const parsed = analyticsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new ApiError(400, 'INVALID_QUERY', 'Invalid export query parameters');
    }

    const format = parsed.data.format ?? 'csv';
    const dateFrom = parsed.data.dateFrom
      ? new Date(parsed.data.dateFrom)
      : undefined;
    const dateTo = parsed.data.dateTo
      ? new Date(parsed.data.dateTo)
      : undefined;

    if (dateFrom && Number.isNaN(dateFrom.getTime())) {
      throw new ApiError(400, 'INVALID_QUERY', 'Invalid dateFrom value');
    }
    if (dateTo && Number.isNaN(dateTo.getTime())) {
      throw new ApiError(400, 'INVALID_QUERY', 'Invalid dateTo value');
    }
    if (dateTo) dateTo.setHours(23, 59, 59, 999);

    const [invoices, claims] = await Promise.all([
      Invoice.find().populate('patientId', 'fullName mrn').lean(),
      InsuranceClaim.find()
        .select('status claimedMinor approvedMinor settledMinor createdAt')
        .lean(),
    ]);

    const normalized = invoices.map((inv) => {
      const patient = inv.patientId as unknown as {
        fullName?: string;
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
        createdAt:
          (inv as unknown as { createdAt?: Date }).createdAt ?? inv.dueDate,
        payments: inv.payments ?? [],
        items: inv.items ?? [],
      };
    });

    const analytics = computeFinancialAnalytics(normalized, claims, {
      dateFrom,
      dateTo,
    });
    const rangeLabel = `${parsed.data.dateFrom || 'All Time'} to ${
      parsed.data.dateTo || 'Present'
    }`;
    const csv = generateFinancialReportCsv(analytics, rangeLabel);

    if (format === 'excel') {
      res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="medcore-financial-report.xls"'
      );
      res.send(`\uFEFF${csv}`);
      return;
    }

    if (format === 'pdf') {
      const pdf = generateReceiptPdfBuffer({
        receiptNumber: 'FIN-RPT',
        referenceId: rangeLabel,
        invoiceNumber: `Invoices: ${analytics.kpis.outstandingInvoicesCount} open`,
        patientName: 'MedCore HMS Financial Report',
        patientMrn: `Total Rev: INR ${(
          analytics.kpis.totalRevenueMinor / 100
        ).toFixed(2)}`,
        method: 'ALL_METHODS',
        amountMinor: analytics.kpis.totalRevenueMinor,
        paidAt: new Date().toISOString(),
        recordedByName: req.user?.fullName ?? 'Billing',
        notes: `Outstanding: INR ${(
          analytics.kpis.totalOutstandingMinor / 100
        ).toFixed(2)}`,
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="medcore-financial-report.pdf"'
      );
      res.send(pdf);
      return;
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="medcore-financial-report.csv"'
    );
    res.send(csv);
  })
);

billingRouter.get(
  '/invoices',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST', 'PATIENT'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};

    if (req.user?.role === 'PATIENT' && !req.user.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Patient identity is not linked');
    }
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

billingRouter.post(
  '/invoices',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  validateBody(createInvoiceSchema),
  asyncHandler(async (req, res) => {
    const discountValue =
      req.body.discountMinor !== undefined
        ? req.body.discountMinor
        : req.body.discountValue;

    const totals = calculateInvoiceTotals(
      req.body.items,
      req.body.discountType,
      discountValue,
      req.body.taxPct
    );

    const count = await Invoice.countDocuments();
    const invoiceNumber = `INV-${String(5001 + count).padStart(5, '0')}`;
    const dueDate = req.body.dueDate
      ? new Date(req.body.dueDate)
      : new Date(Date.now() + 7 * 86400_000);

    if (Number.isNaN(dueDate.getTime())) {
      throw new ApiError(400, 'INVALID_DUE_DATE', 'Invalid invoice due date');
    }

    const invoice = await Invoice.create({
      invoiceNumber,
      patientId: req.body.patientId,
      departmentName: req.body.departmentName,
      items: totals.items,
      subtotalMinor: totals.subtotalMinor,
      taxMinor: totals.taxMinor,
      discountMinor: totals.discountMinor,
      totalMinor: totals.totalMinor,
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
      summary: `Generated ${invoiceNumber} for INR ${(
        totals.totalMinor / 100
      ).toFixed(2)}`,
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

    if (invoice.payments.some((payment) => payment.referenceId === referenceId)) {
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
      summary: `Payment ${referenceId} (${receiptNumber}) of INR ${(
        appliedMinor / 100
      ).toFixed(2)} on ${invoice.invoiceNumber}`,
    });

    res.json({ data: invoice });
  })
);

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
      (entry) => entry.referenceId === req.params.referenceId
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
      (entry) => entry.referenceId === req.params.referenceId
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

    const nextRefunded = (payment.refundedMinor ?? 0) + req.body.amountMinor;
    payment.refundedMinor = nextRefunded;
    payment.refundReason = req.body.reason;
    payment.refundedAt = new Date();
    payment.refundedByName = req.user?.fullName ?? 'Billing';

    if (nextRefunded >= payment.amountMinor) {
      payment.status = 'REFUNDED';
    }

    invoice.paidMinor = Math.max(0, invoice.paidMinor - req.body.amountMinor);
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
      summary: `Refunded INR ${(req.body.amountMinor / 100).toFixed(2)} for ${
        payment.referenceId
      } on ${invoice.invoiceNumber}: ${req.body.reason}`,
    });

    res.json({ data: invoice });
  })
);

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
      (entry) => entry.referenceId === req.params.referenceId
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

billingRouter.get(
  '/claims',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const claims = await InsuranceClaim.find()
      .populate('patientId', 'mrn fullName insurance')
      .populate('invoiceId', 'invoiceNumber totalMinor paidMinor status')
      .sort({ createdAt: -1 })
      .lean();

    const metrics = computeClaimsDashboardMetrics(claims);
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const status = String(req.query.status ?? 'ALL');

    const filtered = claims.filter((claim) => {
      if (status !== 'ALL' && claim.status !== status) {
        return false;
      }

      if (q) {
        const patient = claim.patientId as unknown as {
          fullName?: string;
          mrn?: string;
        } | null;

        const haystack =
          `${claim.claimNumber} ${claim.providerName} ${claim.policyNumber} ` +
          `${patient?.fullName ?? ''} ${patient?.mrn ?? ''}`.toLowerCase();

        if (!haystack.includes(q)) {
          return false;
        }
      }

      return true;
    });

    res.json({ data: filtered, metrics });
  })
);

billingRouter.post(
  '/claims',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  validateBody(createClaimSchema),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.body.invoiceId).lean();
    if (!invoice) {
      throw new ApiError(404, 'INVOICE_NOT_FOUND', 'Linked invoice not found');
    }

    const count = await InsuranceClaim.countDocuments();
    const claimNumber = `CLM-${String(3001 + count).padStart(5, '0')}`;
    const actor = req.user?.fullName ?? 'Billing';

    const claim = await InsuranceClaim.create({
      claimNumber,
      patientId: req.body.patientId,
      invoiceId: req.body.invoiceId,
      providerName: req.body.providerName,
      policyNumber: req.body.policyNumber,
      claimedMinor: req.body.claimedMinor,
      approvedMinor: 0,
      status: req.body.status,
      treatmentDetails: req.body.treatmentDetails,
      remarks: req.body.remarks,
      submittedAt: req.body.status === 'SUBMITTED' ? new Date() : undefined,
      statusHistory: [
        {
          status: req.body.status,
          changedByName: actor,
          changedAt: new Date(),
          remarks: req.body.remarks,
        },
      ],
    });

    await recordAudit({
      actorId: req.user?.userId,
      actorName: actor,
      actorRole: req.user?.role ?? 'BILLING',
      action: 'CREATE_INSURANCE_CLAIM',
      entityType: 'InsuranceClaim',
      entityId: String(claim._id),
      summary: `Created claim ${claimNumber} for ${req.body.providerName}`,
    });

    res.status(201).json({ data: claim });
  })
);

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

    if (
      req.body.status !== claim.status &&
      !canTransitionClaimStatus(claim.status, req.body.status)
    ) {
      throw new ApiError(
        409,
        'INVALID_CLAIM_TRANSITION',
        `Cannot transition claim from ${claim.status} to ${req.body.status}`
      );
    }

    if (req.body.status === 'REJECTED' && !req.body.rejectionReason?.trim()) {
      throw new ApiError(
        400,
        'REJECTION_REASON_REQUIRED',
        'Rejection reason is mandatory when rejecting a claim'
      );
    }

    const actor = req.user?.fullName ?? 'Billing';
    claim.status = req.body.status;

    if (req.body.approvedMinor !== undefined) {
      claim.approvedMinor = Math.min(claim.claimedMinor, req.body.approvedMinor);
      claim.rejectedMinor = Math.max(
        0,
        claim.claimedMinor - claim.approvedMinor
      );
    }

    if (req.body.rejectionReason !== undefined) {
      claim.rejectionReason = req.body.rejectionReason;
    }
    if (req.body.remarks !== undefined) {
      claim.remarks = req.body.remarks;
    }

    claim.processedByName = actor;
    claim.processedAt = new Date();
    claim.statusHistory.push({
      status: req.body.status,
      changedByName: actor,
      changedAt: new Date(),
      remarks: req.body.rejectionReason || req.body.remarks,
    });

    await claim.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: actor,
      actorRole: req.user?.role ?? 'BILLING',
      action: 'UPDATE_INSURANCE_CLAIM',
      entityType: 'InsuranceClaim',
      entityId: String(claim._id),
      summary: `Claim ${claim.claimNumber} updated to ${claim.status}`,
    });

    res.json({ data: claim });
  })
);

billingRouter.post(
  '/claims/:id/settle',
  authenticate,
  requireRoles('ADMIN', 'BILLING'),
  validateBody(settleClaimSchema),
  asyncHandler(async (req, res) => {
    const claim = await InsuranceClaim.findById(req.params.id);
    if (!claim) {
      throw new ApiError(404, 'CLAIM_NOT_FOUND', 'Insurance claim not found');
    }

    if (claim.status === 'SETTLED') {
      throw new ApiError(409, 'ALREADY_SETTLED', 'Insurance claim is already settled');
    }

    if (!canTransitionClaimStatus(claim.status, 'SETTLED')) {
      throw new ApiError(
        409,
        'INVALID_CLAIM_TRANSITION',
        `Cannot settle claim in status ${claim.status}`
      );
    }

    const actor = req.user?.fullName ?? 'Billing';
    claim.status = 'SETTLED';
    claim.settledMinor = Math.min(
      claim.approvedMinor || claim.claimedMinor,
      req.body.settledMinor
    );
    claim.settlementReference = req.body.settlementReference;
    claim.paymentReference = req.body.paymentReference;
    claim.settlementDate = new Date();
    claim.statusHistory.push({
      status: 'SETTLED',
      changedByName: actor,
      changedAt: new Date(),
      remarks: `Settled ${req.body.settlementReference}`,
    });

    await claim.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: actor,
      actorRole: req.user?.role ?? 'BILLING',
      action: 'SETTLE_INSURANCE_CLAIM',
      entityType: 'InsuranceClaim',
      entityId: String(claim._id),
      summary: `Settled claim ${claim.claimNumber} (${req.body.settlementReference})`,
    });

    res.json({ data: claim });
  })
);

billingRouter.post(
  '/claims/:id/documents',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  validateBody(uploadDocSchema),
  asyncHandler(async (req, res) => {
    const claim = await InsuranceClaim.findById(req.params.id);
    if (!claim) {
      throw new ApiError(404, 'CLAIM_NOT_FOUND', 'Insurance claim not found');
    }

    const check = validateClaimDocument(
      req.body.mimeType,
      req.body.sizeBytes
    );
    if (!check.valid) {
      throw new ApiError(
        400,
        'INVALID_DOCUMENT',
        check.reason ?? 'Invalid document'
      );
    }

    const actor = req.user?.fullName ?? 'Billing';
    claim.documents.push({
      name: req.body.name,
      category: req.body.category,
      mimeType: req.body.mimeType,
      sizeBytes: req.body.sizeBytes,
      uploadedAt: new Date(),
      uploadedByName: actor,
    });

    await claim.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: actor,
      actorRole: req.user?.role ?? 'BILLING',
      action: 'UPLOAD_CLAIM_DOCUMENT',
      entityType: 'InsuranceClaim',
      entityId: String(claim._id),
      summary: `Uploaded ${req.body.category} (${req.body.name}) to ${claim.claimNumber}`,
    });

    res.status(201).json({ data: claim });
  })
);