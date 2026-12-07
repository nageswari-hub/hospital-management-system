import mongoose, { Schema, type Document } from 'mongoose';

export interface IMedicine extends Document {
  sku: string;
  name: string;
  genericName: string;
  category: string;
  batchNo: string;
  expiryDate: Date;
  stockQty: number;
  reorderLevel: number;
  unitPriceMinor: number;
  manufacturer: string;
}

const medicineSchema = new Schema<IMedicine>(
  {
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    genericName: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    batchNo: { type: String, required: true, trim: true },
    expiryDate: { type: Date, required: true },
    stockQty: { type: Number, required: true, min: 0 },
    reorderLevel: { type: Number, required: true, min: 0, default: 25 },
    unitPriceMinor: { type: Number, required: true, min: 0 },
    manufacturer: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

medicineSchema.index({ stockQty: 1, expiryDate: 1 });

export const Medicine = mongoose.model<IMedicine>('Medicine', medicineSchema);
