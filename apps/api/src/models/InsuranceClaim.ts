import mongoose, { Schema, type Document } from 'mongoose';

export interface IInsuranceClaim extends Document {
  claimNumber: string;
  invoiceId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  providerName: string;
  policyNumber: string;
  claimedMinor: number;
  approvedMinor: number;
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'SETTLED';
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
    status: {
      type: String,
      enum: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'SETTLED'],
      default: 'SUBMITTED',
    },
    remarks: { type: String, trim: true },
  },
  { timestamps: true }
);

insuranceClaimSchema.index({ status: 1, createdAt: -1 });

export const InsuranceClaim = mongoose.model<IInsuranceClaim>('InsuranceClaim', insuranceClaimSchema);
