import { Router } from 'express';
import { BillingNotification } from '../models/BillingNotification.js';
import { filterAndPaginateNotifications } from '../utils/billingNotifications.js';
import { generateReceiptPdfBuffer } from '../utils/invoicePdf.js';
import { validatePaymentAmount, validateRefundAmount } from '../utils/billingMetrics.js';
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

const notificationPrefs = {
  inApp: true,
  email: false,
  sms: false,
  categories: ['INVOICE', 'PAYMENT', 'REFUND', 'CLAIM', 'REMINDER'],
  dueReminderDays: 7,
};

billingRouter.get(
  '/notifications',
  authenticate,
  requireRoles('ADMIN', 'BILLING', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const all = await BillingNotification.find({ archived: false }).sort({ createdAt: -1 }).lean();
    const result = filterAndPaginateNotifications(all, {
      search: req.query.q ? String(req.query.q) : undefined,
      category: req.query.category ? String(req.query.category) : 'ALL',