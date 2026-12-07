import mongoose, { Schema, type Document } from 'mongoose';

export interface IPrescriptionItem {
  medicineId: mongoose.Types.ObjectId;
  medicineName: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  quantity: number;
  instructions?: string;
}

export interface IPrescription extends Document {
  rxNumber: string;
  patientId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  consultationId?: mongoose.Types.ObjectId;
  items: IPrescriptionItem[];
  status: 'PENDING' | 'DISPENSED' | 'CANCELLED';
  dispensedByName?: string;
  dispensedAt?: Date;
}

const prescriptionSchema = new Schema<IPrescription>(
  {
    rxNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    consultationId: { type: Schema.Types.ObjectId, ref: 'Consultation' },
    items: [
      {
        medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true },
        medicineName: { type: String, required: true },
        dosage: { type: String, required: true },
        frequency: { type: String, required: true },
        durationDays: { type: Number, required: true, min: 1 },
        quantity: { type: Number, required: true, min: 1 },
        instructions: { type: String },
      },
    ],
    status: { type: String, enum: ['PENDING', 'DISPENSED', 'CANCELLED'], default: 'PENDING' },
    dispensedByName: { type: String },
    dispensedAt: { type: Date },
  },
  { timestamps: true }
);

prescriptionSchema.index({ status: 1, createdAt: -1 });
prescriptionSchema.index({ patientId: 1, createdAt: -1 });

export const Prescription = mongoose.model<IPrescription>('Prescription', prescriptionSchema);
