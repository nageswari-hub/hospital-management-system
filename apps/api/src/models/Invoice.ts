import mongoose, { Schema, type Document } from 'mongoose';

export interface IInvoiceItem {
  category: 'CONSULTATION' | 'BED' | 'LAB' | 'PHARMACY' | 'PROCEDURE' | 'EMERGENCY';
  description: string;
  qty: number;
  unitPriceMinor: number;
  totalMinor: number;
}

export interface IPaymentEntry {
  method: 'CASH' | 'CARD' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'UPI' | 'INSURANCE' | 'ONLINE_GATEWAY';
  amountMinor: number;
  referenceId: string;
  receiptNumber?: string;
  status?: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
  paidAt: Date;
  recordedByName: string;
  notes?: string;
  refundedMinor?: number;
  refundReason?: string;
  refundedAt?: Date;
  refundedByName?: string;
  verifiedAt?: Date;
  verifiedByName?: string;
}

export interface IInvoice extends Document {
  invoiceNumber: string;
  sourceKey?: string;
  patientId: mongoose.Types.ObjectId;
  departmentName: string;
  items: IInvoiceItem[];
  subtotalMinor: number;
  taxMinor: number;
  discountMinor: number;
  totalMinor: number;
  paidMinor: number;
  status: 'DRAFT' | 'UNPAID' | 'PARTIAL' | 'PAID' | 'REFUNDED' | 'CANCELLED';
  payments: IPaymentEntry[];
  dueDate: Date;
  notes?: string;
  cancelledReason?: string;
  cancelledByName?: string;
  cancelledAt?: Date;
  updatedByName?: string;
}

const invoiceSchema = new Schema<IInvoice>(
  {
    invoiceNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    sourceKey: { type: String, unique: true, sparse: true, trim: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    departmentName: { type: String, required: true, default: 'General' },
    items: [
      {
        category: {
          type: String,
          enum: ['CONSULTATION', 'BED', 'LAB', 'PHARMACY', 'PROCEDURE', 'EMERGENCY'],
          required: true,
        },
        description: { type: String, required: true },
        qty: { type: Number, required: true, min: 1 },
        unitPriceMinor: { type: Number, required: true, min: 0 },
        totalMinor: { type: Number, required: true, min: 0 },
      },
    ],
    subtotalMinor: { type: Number, required: true, min: 0 },
    taxMinor: { type: Number, required: true, min: 0, default: 0 },
    discountMinor: { type: Number, required: true, min: 0, default: 0 },
    totalMinor: { type: Number, required: true, min: 0 },
    paidMinor: { type: Number, required: true, min: 0, default: 0 },
    status: {
      type: String,
      enum: ['DRAFT', 'UNPAID', 'PARTIAL', 'PAID', 'REFUNDED', 'CANCELLED'],
      default: 'UNPAID',
    },
    payments: [
      {
        method: {
          type: String,
          enum: ['CASH', 'CARD', 'DEBIT_CARD', 'CREDIT_CARD', 'UPI', 'INSURANCE', 'ONLINE_GATEWAY'],
          required: true,
        },
        amountMinor: { type: Number, required: true, min: 1 },
        referenceId: { type: String, required: true },
        receiptNumber: { type: String },
        status: {
          type: String,
          enum: ['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'],
          default: 'SUCCESS',
        },
        paidAt: { type: Date, default: Date.now },
        recordedByName: { type: String, required: true },
        notes: { type: String },
        refundedMinor: { type: Number, default: 0 },
        refundReason: { type: String },
        refundedAt: { type: Date },
        refundedByName: { type: String },
        verifiedAt: { type: Date },
        verifiedByName: { type: String },
      },
    ],
    dueDate: { type: Date, required: true },
    notes: { type: String, trim: true },
    cancelledReason: { type: String, trim: true },
    cancelledByName: { type: String, trim: true },
    cancelledAt: { type: Date },
    updatedByName: { type: String, trim: true },
  },
  { timestamps: true }
);

invoiceSchema.index({ patientId: 1, createdAt: -1 });
invoiceSchema.index({ status: 1, createdAt: -1 });

export const Invoice = mongoose.model<IInvoice>('Invoice', invoiceSchema);