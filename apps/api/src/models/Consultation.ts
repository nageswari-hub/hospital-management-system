import mongoose, { Schema, type Document } from 'mongoose';

export interface IConsultation extends Document {
  appointmentId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  chiefComplaint: string;
  clinicalNotes: string;
  diagnosisCode: string;
  diagnosisName: string;
  followUpDate?: Date;
}

const consultationSchema = new Schema<IConsultation>(
  {
    appointmentId: { type: Schema.Types.ObjectId, ref: 'Appointment', required: true, unique: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    chiefComplaint: { type: String, required: true, trim: true },
    clinicalNotes: { type: String, required: true, trim: true },
    diagnosisCode: { type: String, required: true, trim: true },
    diagnosisName: { type: String, required: true, trim: true },
    followUpDate: { type: Date },
  },
  { timestamps: true }
);

consultationSchema.index({ patientId: 1, createdAt: -1 });

export const Consultation = mongoose.model<IConsultation>('Consultation', consultationSchema);
