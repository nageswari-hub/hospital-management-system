import mongoose, { Schema, type Document } from 'mongoose';

export interface ILabOrder extends Document {
  orderCode: string;
  patientId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  testName: string;
  category: 'HEMATOLOGY' | 'BIOCHEMISTRY' | 'RADIOLOGY' | 'MICROBIOLOGY' | 'CARDIOLOGY';
  priority: 'ROUTINE' | 'STAT';
  sampleStatus: 'ORDERED' | 'COLLECTED' | 'PROCESSING' | 'COMPLETED';
  resultValue?: string;
  referenceRange?: string;
  unit?: string;
  flag: 'PENDING' | 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL';
  verifiedByName?: string;
  completedAt?: Date;
  priceMinor: number;
}

const labOrderSchema = new Schema<ILabOrder>(
  {
    orderCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    testName: { type: String, required: true, trim: true },
    category: {
      type: String,
      required: true,
      enum: ['HEMATOLOGY', 'BIOCHEMISTRY', 'RADIOLOGY', 'MICROBIOLOGY', 'CARDIOLOGY'],
    },
    priority: { type: String, enum: ['ROUTINE', 'STAT'], default: 'ROUTINE' },
    sampleStatus: {
      type: String,
      enum: ['ORDERED', 'COLLECTED', 'PROCESSING', 'COMPLETED'],
      default: 'ORDERED',
    },
    resultValue: { type: String, trim: true },
    referenceRange: { type: String, trim: true },
    unit: { type: String, trim: true },
    flag: {
      type: String,
      enum: ['PENDING', 'NORMAL', 'HIGH', 'LOW', 'CRITICAL'],
      default: 'PENDING',
    },
    verifiedByName: { type: String },
    completedAt: { type: Date },
    priceMinor: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

labOrderSchema.index({ sampleStatus: 1, priority: 1, createdAt: -1 });
labOrderSchema.index({ patientId: 1, createdAt: -1 });

export const LabOrder = mongoose.model<ILabOrder>('LabOrder', labOrderSchema);
