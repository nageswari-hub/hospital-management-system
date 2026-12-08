import mongoose, { Schema, type Document } from 'mongoose';

export type ConsultationStatus = 'waiting' | 'checked-in' | 'completed';

export interface IConsultation extends Document {
  appointmentId?: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  chiefComplaint: string;
  clinicalNotes?: string;
  icd10Code: string;
  icd10Description?: string;
  diagnosisCode?: string;
  diagnosisName?: string;
  status: ConsultationStatus;
  followUpDate?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const consultationSchema = new Schema<IConsultation>(
  {
    appointmentId: { type: Schema.Types.ObjectId, ref: 'Appointment', unique: true, sparse: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    chiefComplaint: { type: String, required: true, trim: true },
    clinicalNotes: { type: String, trim: true },
    icd10Code: { type: String, required: true, trim: true },
    icd10Description: { type: String, trim: true },
    diagnosisCode: { type: String, trim: true },
    diagnosisName: { type: String, trim: true },
    status: {
      type: String,
      enum: ['waiting', 'checked-in', 'completed'],
      default: 'waiting',
    },
    followUpDate: { type: Date },
  },
  { timestamps: true }
);

consultationSchema.pre('validate', function () {
  if (!this.icd10Code && this.diagnosisCode) {
    this.icd10Code = this.diagnosisCode;
  }
  if (!this.icd10Description && this.diagnosisName) {
    this.icd10Description = this.diagnosisName;
  }
});

consultationSchema.index({ patientId: 1, createdAt: -1 });
consultationSchema.index({ doctorId: 1, status: 1, createdAt: -1 });

export const Consultation = mongoose.model<IConsultation>('Consultation', consultationSchema);
