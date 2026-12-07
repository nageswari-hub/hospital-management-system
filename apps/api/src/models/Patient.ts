import mongoose, { Schema, type Document } from 'mongoose';

export interface IPatient extends Document {
  userId?: mongoose.Types.ObjectId;
  mrn: string;
  fullName: string;
  dateOfBirth: Date;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  bloodGroup: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
  phone: string;
  email?: string;
  address: string;
  allergies: string[];
  emergencyContact: {
    name: string;
    relation: string;
    phone: string;
  };
  insurance?: {
    provider: string;
    policyNumber: string;
    validTill?: Date;
  };
  careStatus: 'OPD' | 'IPD' | 'DISCHARGED';
  primaryDoctorId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const patientSchema = new Schema<IPatient>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    mrn: { type: String, required: true, unique: true, uppercase: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    dateOfBirth: { type: Date, required: true },
    gender: { type: String, required: true, enum: ['MALE', 'FEMALE', 'OTHER'] },
    bloodGroup: {
      type: String,
      required: true,
      enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
    },
    phone: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    address: { type: String, required: true, trim: true },
    allergies: { type: [String], default: [] },
    emergencyContact: {
      name: { type: String, required: true },
      relation: { type: String, required: true },
      phone: { type: String, required: true },
    },
    insurance: {
      provider: { type: String },
      policyNumber: { type: String },
      validTill: { type: Date },
    },
    careStatus: { type: String, enum: ['OPD', 'IPD', 'DISCHARGED'], default: 'OPD' },
    primaryDoctorId: { type: Schema.Types.ObjectId, ref: 'Doctor' },
  },
  { timestamps: true }
);

patientSchema.index({ fullName: 'text', phone: 1, careStatus: 1 });
patientSchema.index({ userId: 1 });

export const Patient = mongoose.model<IPatient>('Patient', patientSchema);
