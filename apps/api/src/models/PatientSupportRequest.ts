import mongoose, { Schema, type Document } from 'mongoose';

export interface IPatientSupportRequest extends Document {
  patientId: mongoose.Types.ObjectId;
  category: 'APPOINTMENT' | 'BILLING' | 'MEDICAL_RECORD' | 'OTHER';
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  createdAt: Date;
  updatedAt: Date;
}

const patientSupportRequestSchema = new Schema<IPatientSupportRequest>(
  {
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    category: { type: String, enum: ['APPOINTMENT', 'BILLING', 'MEDICAL_RECORD', 'OTHER'], required: true },
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED'], default: 'OPEN' },
  },
  { timestamps: true }
);

patientSupportRequestSchema.index({ patientId: 1, createdAt: -1 });

export const PatientSupportRequest = mongoose.model<IPatientSupportRequest>(
  'PatientSupportRequest',
  patientSupportRequestSchema
);
