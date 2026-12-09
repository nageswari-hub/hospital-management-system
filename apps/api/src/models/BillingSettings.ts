import mongoose, { Schema, type Document } from 'mongoose';

export interface IBillingSettings extends Document {
  key: string;
  hospitalName: string;
  hospitalAddress: string;
  contactEmail: string;
  contactPhone: string;
  taxEnabled: boolean;
  defaultTaxPct: number;
  invoicePrefix: string;
  nextSequenceNumber: number;
  defaultDueDays: number;
  currency: string;
  enabledPaymentMethods: string[];
  updatedByName?: string;
}

const billingSettingsSchema = new Schema<IBillingSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'DEFAULT' },
    hospitalName: { type: String, required: true, default: 'MedCore Hospital' },
    hospitalAddress: { type: String, required: true, default: '100 Healthcare Avenue, Bengaluru' },
    contactEmail: { type: String, required: true, default: 'billing@medcore.hms' },
    contactPhone: { type: String, required: true, default: '+91-80-4000-1000' },
    taxEnabled: { type: Boolean, default: true },
    defaultTaxPct: { type: Number, min: 0, max: 30, default: 5 },
    invoicePrefix: { type: String, required: true, uppercase: true, trim: true, default: 'INV' },
    nextSequenceNumber: { type: Number, min: 1, default: 5001 },
    defaultDueDays: { type: Number, min: 1, max: 90, default: 7 },
    currency: { type: String, default: 'INR' },
    enabledPaymentMethods: {
      type: [String],
      default: ['CASH', 'UPI', 'DEBIT_CARD', 'CREDIT_CARD', 'ONLINE_GATEWAY'],
    },
    updatedByName: { type: String },
  },
  { timestamps: true }
);

export const BillingSettings = mongoose.model<IBillingSettings>('BillingSettings', billingSettingsSchema);
