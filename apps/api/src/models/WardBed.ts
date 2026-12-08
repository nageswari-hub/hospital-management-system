import mongoose, { Schema, type Document } from 'mongoose';

export type WardType =
  | 'ICU'
  | 'General'
  | 'Private'
  | 'GENERAL'
  | 'MATERNITY'
  | 'PEDIATRICS'
  | 'EMERGENCY'
  | 'PRIVATE';

export type WardBedStatus =
  | 'available'
  | 'occupied'
  | 'maintenance'
  | 'AVAILABLE'
  | 'OCCUPIED'
  | 'MAINTENANCE'
  | 'RESERVED';

export interface IWardBed extends Document {
  bedCode: string;
  wardName?: string;
  wardType: WardType;
  floor?: string;
  dailyRateMinor?: number;
  status: WardBedStatus;
  currentPatientId?: mongoose.Types.ObjectId | null;
  admittedAt?: Date | null;
  assignedNurseName?: string;
  createdAt: Date;
  updatedAt: Date;
}

const wardBedSchema = new Schema<IWardBed>(
  {
    bedCode: { type: String, required: true, unique: true, trim: true },
    wardName: { type: String, trim: true },
    wardType: {
      type: String,
      required: true,
      enum: ['ICU', 'General', 'Private', 'GENERAL', 'MATERNITY', 'PEDIATRICS', 'EMERGENCY', 'PRIVATE'],
    },
    floor: { type: String, trim: true },
    dailyRateMinor: { type: Number, min: 0 },
    status: {
      type: String,
      enum: ['available', 'occupied', 'maintenance', 'AVAILABLE', 'OCCUPIED', 'MAINTENANCE', 'RESERVED'],
      default: 'available',
    },
    currentPatientId: { type: Schema.Types.ObjectId, ref: 'Patient', default: null },
    admittedAt: { type: Date, default: null },
    assignedNurseName: { type: String, trim: true },
  },
  { timestamps: true }
);

wardBedSchema.index({ wardType: 1, status: 1 });

export const WardBed = mongoose.model<IWardBed>('WardBed', wardBedSchema);
