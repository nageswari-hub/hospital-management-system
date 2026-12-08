import mongoose, { Schema, type Document } from 'mongoose';

export type LabPriority = 'ROUTINE' | 'URGENT' | 'STAT';
export type LabStage = 'ordered' | 'collected' | 'processing' | 'verified';
export type LabSampleStatus = 'ORDERED' | 'COLLECTED' | 'PROCESSING' | 'COMPLETED';
export type LabCategory = 'HEMATOLOGY' | 'BIOCHEMISTRY' | 'RADIOLOGY' | 'MICROBIOLOGY' | 'CARDIOLOGY';
export type LabFlag = 'NORMAL' | 'ABNORMAL' | 'CRITICAL' | 'PENDING' | 'HIGH' | 'LOW';

export interface ILabOrder extends Document {
  labCode: string;
  orderCode?: string;
  patientId: mongoose.Types.ObjectId;
  orderedBy?: mongoose.Types.ObjectId;
  doctorId?: mongoose.Types.ObjectId;
  consultationId?: mongoose.Types.ObjectId;
  testName: string;
  specialty: string;
  category: LabCategory;
  priority: LabPriority;
  stage: LabStage;
  sampleStatus: LabSampleStatus;
  resultValue: string;
  referenceRange: string;
  unit?: string;
  flag: LabFlag;
  verifiedByName?: string;
  verifiedAt?: Date | null;
  completedAt?: Date;
  priceMinor?: number;
  createdAt: Date;
  updatedAt: Date;
}

const labOrderSchema = new Schema<ILabOrder>(
  {
    labCode: { type: String, required: true, unique: true, trim: true },
    orderCode: { type: String, unique: true, sparse: true, uppercase: true, trim: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    orderedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor' },
    consultationId: { type: Schema.Types.ObjectId, ref: 'Consultation' },
    testName: { type: String, required: true, trim: true },
    specialty: { type: String, default: 'General', trim: true },
    category: {
      type: String,
      enum: ['HEMATOLOGY', 'BIOCHEMISTRY', 'RADIOLOGY', 'MICROBIOLOGY', 'CARDIOLOGY'],
      default: 'HEMATOLOGY',
    },
    priority: {
      type: String,
      enum: ['ROUTINE', 'URGENT', 'STAT'],
      default: 'ROUTINE',
    },
    stage: {
      type: String,
      enum: ['ordered', 'collected', 'processing', 'verified'],
      default: 'ordered',
    },
    sampleStatus: {
      type: String,
      enum: ['ORDERED', 'COLLECTED', 'PROCESSING', 'COMPLETED'],
      default: 'ORDERED',
    },
    resultValue: { type: String, default: '', trim: true },
    referenceRange: { type: String, default: '', trim: true },
    unit: { type: String, trim: true },
    flag: {
      type: String,
      enum: ['NORMAL', 'ABNORMAL', 'CRITICAL', 'PENDING', 'HIGH', 'LOW'],
      default: 'NORMAL',
    },
    verifiedByName: { type: String },
    verifiedAt: { type: Date, default: null },
    completedAt: { type: Date },
    priceMinor: { type: Number, min: 0 },
  },
  { timestamps: true }
);

labOrderSchema.pre('validate', function () {
  if (!this.labCode && this.orderCode) {
    this.labCode = this.orderCode;
  }
});

labOrderSchema.index({ stage: 1, priority: 1, createdAt: -1 });
labOrderSchema.index({ sampleStatus: 1, priority: 1, createdAt: -1 });
labOrderSchema.index({ patientId: 1, createdAt: -1 });

export const LabOrder = mongoose.model<ILabOrder>('LabOrder', labOrderSchema);
