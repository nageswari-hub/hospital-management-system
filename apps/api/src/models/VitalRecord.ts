import mongoose, { Schema, type Document } from 'mongoose';

export interface IVitalRecord extends Document {
  patientId: mongoose.Types.ObjectId;
  recordedBy?: mongoose.Types.ObjectId;
  recordedByName?: string;
  systolicBP: number;
  diastolicBP: number;
  bpSystolic?: number;
  bpDiastolic?: number;
  heartRate: number;
  spo2: number;
  temperature: number;
  temperatureC?: number;
  respiratoryRate?: number;
  notes?: string;
  recordedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const vitalRecordSchema = new Schema<IVitalRecord>(
  {
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    recordedByName: { type: String, trim: true },
    systolicBP: { type: Number, required: true },
    diastolicBP: { type: Number, required: true },
    bpSystolic: { type: Number },
    bpDiastolic: { type: Number },
    heartRate: { type: Number, required: true },
    spo2: { type: Number, required: true },
    temperature: { type: Number, required: true },
    temperatureC: { type: Number },
    respiratoryRate: { type: Number },
    notes: { type: String, trim: true },
    recordedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

vitalRecordSchema.pre('validate', function () {
  if (this.systolicBP === undefined && this.bpSystolic !== undefined) {
    this.systolicBP = this.bpSystolic;
  }
  if (this.diastolicBP === undefined && this.bpDiastolic !== undefined) {
    this.diastolicBP = this.bpDiastolic;
  }
  if (this.temperature === undefined && this.temperatureC !== undefined) {
    this.temperature = this.temperatureC;
  }
});

vitalRecordSchema.index({ recordedAt: -1 });
vitalRecordSchema.index({ patientId: 1, createdAt: -1 });

export const VitalRecord = mongoose.model<IVitalRecord>('VitalRecord', vitalRecordSchema);
