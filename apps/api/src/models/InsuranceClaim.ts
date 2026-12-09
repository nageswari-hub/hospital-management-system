import mongoose, { Schema, type Document } from 'mongoose';

export interface IInsuranceClaim extends Document {
  claimNumber: string;
  invoiceId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  providerName: string;
  policyNumber: string;
  claimedMinor: number;
  approvedMinor: number;
  rejectedMinor?: number;
  settledMinor?: number;
  status: 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'PARTIALLY_APPROVED' | 'REJECTED' | 'SETTLED';
  treatmentDetails?: string;
  submittedAt?: Date;
  processedByName?: string;
  processedAt?: Date;
  rejectionReason?: string;
  settlementReference?: string;
  settlementDate?: Date;
  paymentReference?: string;
  documents: Array<{
    name: string;
    category: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: Date;
    uploadedByName: string;
  }>;
  statusHistory: Array<{
    status: string;
    changedByName: string;
    changedAt: Date;
    remarks?: string;
  }>;
  remarks?: string;
}

const insuranceClaimSchema = new Schema<IInsuranceClaim>(
  {
    claimNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'Invoice', required: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    providerName: { type: String, required: true, trim: true },
    policyNumber: { type: String, required: true, trim: true },
    claimedMinor: { type: Number, required: true, min: 0 },
    approvedMinor: { type: Number, required: true, min: 0, default: 0 },
    rejectedMinor: { type: Number, min: 0, default: 0 },
    settledMinor: { type: Number, min: 0, default: 0 },
    status: {
      type: String,
      enum: ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED', 'SETTLED'],
      default: 'SUBMITTED',
    },
    treatmentDetails: { type: String, trim: true },
    submittedAt: { type: Date },
    processedByName: { type: String, trim: true },
    processedAt: { type: Date },
    rejectionReason: { type: String, trim: true },
    settlementReference: { type: String, trim: true },
    settlementDate: { type: Date },
    paymentReference: { type: String, trim: true },
    documents: [
      {
        name: { type: String, required: true },
        category: { type: String, required: true },
        mimeType: { type: String, required: true },
        sizeBytes: { type: Number, required: true, min: 1 },
        uploadedAt: { type: Date, default: Date.now },
        uploadedByName: { type: String, required: true },
      },
    ],
    statusHistory: [
      {
        status: { type: String, required: true },
        changedByName: { type: String, required: true },
        changedAt: { type: Date, default: Date.now },
        remarks: { type: String },
      },
    ],
    remarks: { type: String, trim: true },
  },
  { timestamps: true }
);

insuranceClaimSchema.index({ status: 1, createdAt: -1 });

export const InsuranceClaim = mongoose.model<IInsuranceClaim>('InsuranceClaim', insuranceClaimSchema);
