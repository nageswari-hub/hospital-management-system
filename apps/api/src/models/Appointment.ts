import mongoose, { Schema, type Document } from 'mongoose';

export interface IAppointment extends Document {
  tokenNumber: string;
  patientId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  departmentId: mongoose.Types.ObjectId;
  scheduledAt: Date;
  slotLabel: string;
  visitType: 'OPD' | 'FOLLOW_UP' | 'EMERGENCY' | 'TELEMEDICINE';
  priority: 'NORMAL' | 'URGENT' | 'EMERGENCY';
  status: 'SCHEDULED' | 'CHECKED_IN' | 'IN_CONSULTATION' | 'COMPLETED' | 'CANCELLED';
  reason: string;
  checkedInAt?: Date;
}

const appointmentSchema = new Schema<IAppointment>(
  {
    tokenNumber: { type: String, required: true, unique: true, trim: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    scheduledAt: { type: Date, required: true },
    slotLabel: { type: String, required: true },
    visitType: { type: String, enum: ['OPD', 'FOLLOW_UP', 'EMERGENCY', 'TELEMEDICINE'], default: 'OPD' },
    priority: { type: String, enum: ['NORMAL', 'URGENT', 'EMERGENCY'], default: 'NORMAL' },
    status: {
      type: String,
      enum: ['SCHEDULED', 'CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED'],
      default: 'SCHEDULED',
    },
    reason: { type: String, required: true, trim: true },
    checkedInAt: { type: Date },
  },
  { timestamps: true }
);

appointmentSchema.index({ doctorId: 1, scheduledAt: 1, status: 1 });
appointmentSchema.index({ patientId: 1, scheduledAt: -1 });

export const Appointment = mongoose.model<IAppointment>('Appointment', appointmentSchema);
