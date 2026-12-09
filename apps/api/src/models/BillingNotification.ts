import mongoose, { Schema, type Document } from 'mongoose';

export type BillingNotificationType =
  | 'INVOICE_CREATED'
  | 'PAYMENT_SUCCESS'
  | 'PAYMENT_PARTIAL'
  | 'PAYMENT_FAILED'
  | 'INVOICE_DUE_SOON'
  | 'INVOICE_OVERDUE'
  | 'REFUND_INITIATED'
  | 'REFUND_COMPLETED'
  | 'CLAIM_SUBMITTED'
  | 'CLAIM_APPROVED'
  | 'CLAIM_REJECTED'
  | 'CLAIM_SETTLED';

export interface IBillingNotification extends Document {
  eventKey: string;
  type: BillingNotificationType;
  category: 'INVOICE' | 'PAYMENT' | 'REFUND' | 'CLAIM' | 'REMINDER';
  title: string;
  message: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  read: boolean;
  archived: boolean;
  invoiceNumber?: string;
  claimNumber?: string;
  channelStatus: {
    inApp: 'DELIVERED';
    email: 'NOT_CONFIGURED' | 'SENT' | 'FAILED';
    sms: 'NOT_CONFIGURED' | 'SENT' | 'FAILED';
  };
}

const billingNotificationSchema = new Schema<IBillingNotification>(
  {
    eventKey: { type: String, required: true, unique: true, trim: true },
    type: { type: String, required: true },
    category: { type: String, enum: ['INVOICE', 'PAYMENT', 'REFUND', 'CLAIM', 'REMINDER'], required: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], default: 'MEDIUM' },
    read: { type: Boolean, default: false },
    archived: { type: Boolean, default: false },
    invoiceNumber: { type: String, trim: true },
    claimNumber: { type: String, trim: true },
    channelStatus: {
      inApp: { type: String, default: 'DELIVERED' },
      email: { type: String, enum: ['NOT_CONFIGURED', 'SENT', 'FAILED'], default: 'NOT_CONFIGURED' },
      sms: { type: String, enum: ['NOT_CONFIGURED', 'SENT', 'FAILED'], default: 'NOT_CONFIGURED' },
    },
  },
  { timestamps: true }
);

billingNotificationSchema.index({ archived: 1, read: 1, createdAt: -1 });

export const BillingNotification = mongoose.model<IBillingNotification>('BillingNotification', billingNotificationSchema);
