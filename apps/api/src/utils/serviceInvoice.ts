import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { Invoice } from '../models/Invoice.js';
import { BillingSettings } from '../models/BillingSettings.js';
import { calculateInvoiceTotals } from './billingMetrics.js';

interface ServiceInvoiceInput {
  sourceKey: string;
  patientId: mongoose.Types.ObjectId;
  departmentName: string;
  category: 'CONSULTATION' | 'BED' | 'LAB' | 'PHARMACY' | 'PROCEDURE' | 'EMERGENCY';
  description: string;
  quantity: number;
  unitPriceMinor: number;
  recordedByName: string;
  session?: mongoose.ClientSession;
}

export async function createServiceInvoice(input: ServiceInvoiceInput) {
  const existingQuery = Invoice.findOne({ sourceKey: input.sourceKey });
  if (input.session) existingQuery.session(input.session);
  const existing = await existingQuery;
  if (existing) return existing;

  const settingsQuery = BillingSettings.findOne({ key: 'DEFAULT' });
  if (input.session) settingsQuery.session(input.session);
  const settings = await settingsQuery;
  const totals = calculateInvoiceTotals(
    [{
      category: input.category,
      description: input.description,
      qty: input.quantity,
      unitPriceMinor: input.unitPriceMinor,
    }],
    'FIXED',
    0,
    settings?.taxEnabled === false ? 0 : settings?.defaultTaxPct ?? 5
  );
  const invoiceNumber = `INV-${randomUUID().toUpperCase()}`;
  const dueDays = settings?.defaultDueDays ?? 7;
  const invoice = new Invoice({
    invoiceNumber,
    sourceKey: input.sourceKey,
    patientId: input.patientId,
    departmentName: input.departmentName,
    items: totals.items,
    subtotalMinor: totals.subtotalMinor,
    taxMinor: totals.taxMinor,
    discountMinor: totals.discountMinor,
    totalMinor: totals.totalMinor,
    paidMinor: 0,
    status: 'UNPAID',
    dueDate: new Date(Date.now() + dueDays * 86400_000),
    notes: `Automatically generated from ${input.sourceKey}`,
    updatedByName: input.recordedByName,
  });
  await invoice.save(input.session ? { session: input.session } : undefined);
  return invoice;
}
