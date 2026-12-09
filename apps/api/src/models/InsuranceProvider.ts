import mongoose, { Schema, type Document } from 'mongoose';

export interface IInsuranceProvider extends Document {
  name: string;
  code: string;
  contactPerson?: string;
  email: string;
  phone: string;
  address?: string;
  supportedPolicyTypes: string[];
  active: boolean;
}

const insuranceProviderSchema = new Schema<IInsuranceProvider>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    contactPerson: { type: String, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, trim: true },
    supportedPolicyTypes: { type: [String], default: ['CASHLESS', 'REIMBURSEMENT'] },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const InsuranceProvider = mongoose.model<IInsuranceProvider>('InsuranceProvider', insuranceProviderSchema);
