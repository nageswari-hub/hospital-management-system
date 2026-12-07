import mongoose, { Schema, type Document } from 'mongoose';

export interface IDepartment extends Document {
  code: string;
  name: string;
  floor: string;
  headDoctorName?: string;
  phoneExtension?: string;
  active: boolean;
}

const departmentSchema = new Schema<IDepartment>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    floor: { type: String, required: true, trim: true },
    headDoctorName: { type: String, trim: true },
    phoneExtension: { type: String, trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Department = mongoose.model<IDepartment>('Department', departmentSchema);
