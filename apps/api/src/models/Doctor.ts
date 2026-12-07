import mongoose, { Schema, type Document } from 'mongoose';

export interface IDoctor extends Document {
  userId: mongoose.Types.ObjectId;
  employeeNo: string;
  fullName: string;
  departmentId: mongoose.Types.ObjectId;
  specialization: string;
  qualification: string;
  consultationFeeMinor: number;
  shiftLabel: string;
  available: boolean;
}

const doctorSchema = new Schema<IDoctor>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    employeeNo: { type: String, required: true, unique: true, uppercase: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    specialization: { type: String, required: true, trim: true },
    qualification: { type: String, required: true, trim: true },
    consultationFeeMinor: { type: Number, required: true, min: 0 },
    shiftLabel: { type: String, default: '09:00 AM - 05:00 PM' },
    available: { type: Boolean, default: true },
  },
  { timestamps: true }
);

doctorSchema.index({ departmentId: 1, available: 1 });

export const Doctor = mongoose.model<IDoctor>('Doctor', doctorSchema);
