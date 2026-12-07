import mongoose, { Schema, type Document } from 'mongoose';

export interface IWardBed extends Document {
  bedCode: string;
  wardName: string;
  wardType: 'ICU' | 'GENERAL' | 'MATERNITY' | 'PEDIATRICS' | 'EMERGENCY' | 'PRIVATE';
  floor: string;
  dailyRateMinor: number;
  status: 'AVAILABLE' | 'OCCUPIED' | 'MAINTENANCE' | 'RESERVED';
  currentPatientId?: mongoose.Types.ObjectId | null;
  admittedAt?: Date | null;
  assignedNurseName?: string;
}

const wardBedSchema = new Schema<IWardBed>(
  {
    bedCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    wardName: { type: String, required: true, trim: true },
    wardType: {
      type: String,
      required: true,
      enum: ['ICU', 'GENERAL', 'MATERNITY', 'PEDIATRICS', 'EMERGENCY', 'PRIVATE'],
    },
    floor: { type: String, required: true, trim: true },
    dailyRateMinor: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['AVAILABLE', 'OCCUPIED', 'MAINTENANCE', 'RESERVED'],
      default: 'AVAILABLE',
    },
    currentPatientId: { type: Schema.Types.ObjectId, ref: 'Patient', default: null },
    admittedAt: { type: Date, default: null },
    assignedNurseName: { type: String },
  },
  { timestamps: true }
);

wardBedSchema.index({ wardType: 1, status: 1 });

export const WardBed = mongoose.model<IWardBed>('WardBed', wardBedSchema);
