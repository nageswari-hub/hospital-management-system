import mongoose, { Schema, type Document } from 'mongoose';

export interface IVitalRecord extends Document {
  patientId: mongoose.Types.ObjectId;
  recordedByName: string;
  bpSystolic: number;
  bpDiastolic: number;
  heartRate: number;
  spo2: number;
  temperatureC: number;
  respiratoryRate: number;
  notes?: string;
  createdAt: Date;
}

const vitalRecordSchema = new Schema<IVitalRecord>(
  {
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    recordedByName: { type: String, required: true, trim: true },
    bpSystolic: { type: Number, required: true, min: 40, max: 300 },
    bpDiastolic: { type: Number, required: true, min: 20, max: 200 },
    heartRate: { type: Number, required: true, min: 20, max: 250 },
    spo2: { type: Number, required: true, min: 50, max: 100 },
    temperatureC: { type: Number, required: true, min: 30, max: 45 },
    respiratoryRate: { type: Number, required: true, min: 5, max: 60 },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

vitalRecordSchema.index({ patientId: 1, createdAt: -1 });

export const VitalRecord = mongoose.model<IVitalRecord>('VitalRecord', vitalRecordSchema);
