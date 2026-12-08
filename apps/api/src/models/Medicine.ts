import mongoose, { Schema, type Document } from 'mongoose';

export type MedicineDosageForm =
  | 'TABLET'
  | 'CAPSULE'
  | 'SYRUP'
  | 'INJECTION'
  | 'OINTMENT'
  | 'DROPS'
  | 'INHALER'
  | 'OTHER';

export type MedicineStockStatus = 'OUT_OF_STOCK' | 'LOW_STOCK' | 'IN_STOCK';

export interface IMedicineBatch {
  batchNo: string;
  expiryDate: Date;
  manufacturedDate?: Date;
  qty: number;
  receivedAt: Date;
}

export interface IMedicine extends Document {
  sku: string;
  name: string;
  genericName: string;
  category: string;
  dosageForm?: MedicineDosageForm;
  strength?: string;
  unit: string;
  batchNo: string;
  expiryDate: Date;
  batches: IMedicineBatch[];
  stockQty: number;
  reorderLevel: number;
  unitPriceMinor: number;
  manufacturer: string;
  storageCondition?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  readonly isLowStock?: boolean;
  readonly isExpired?: boolean;
  readonly isExpiringSoon?: boolean;
  readonly stockStatus?: MedicineStockStatus;
}

const EXPIRY_WARNING_DAYS = 60;
const MS_PER_DAY = 86_400_000;

const medicineBatchSchema = new Schema<IMedicineBatch>(
  {
    batchNo: { type: String, required: true, uppercase: true, trim: true },
    expiryDate: { type: Date, required: true },
    manufacturedDate: { type: Date },
    qty: { type: Number, required: true, min: 0 },
    receivedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const medicineSchema = new Schema<IMedicine>(
  {
    sku: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      minlength: 2,
    },
    name: { type: String, required: true, trim: true },
    genericName: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    dosageForm: {
      type: String,
      enum: ['TABLET', 'CAPSULE', 'SYRUP', 'INJECTION', 'OINTMENT', 'DROPS', 'INHALER', 'OTHER'],
    },
    strength: { type: String, trim: true },
    unit: { type: String, trim: true, default: 'units' },
    batchNo: { type: String, required: true, uppercase: true, trim: true },
    expiryDate: { type: Date, required: true },
    batches: { type: [medicineBatchSchema], default: [] },
    stockQty: { type: Number, required: true, min: 0, default: 0 },
    reorderLevel: { type: Number, required: true, min: 0, default: 25 },
    unitPriceMinor: { type: Number, required: true, min: 0 },
    manufacturer: { type: String, required: true, trim: true },
    storageCondition: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

medicineSchema.virtual('isLowStock').get(function () {
  return this.stockQty <= this.reorderLevel;
});

medicineSchema.virtual('isExpired').get(function () {
  return this.expiryDate ? this.expiryDate.getTime() <= Date.now() : false;
});

medicineSchema.virtual('isExpiringSoon').get(function () {
  if (!this.expiryDate) return false;
  const threshold = Date.now() + EXPIRY_WARNING_DAYS * MS_PER_DAY;
  return this.expiryDate.getTime() <= threshold;
});

medicineSchema.virtual('stockStatus').get(function (): MedicineStockStatus {
  if (this.stockQty <= 0) return 'OUT_OF_STOCK';
  if (this.stockQty <= this.reorderLevel) return 'LOW_STOCK';
  return 'IN_STOCK';
});

medicineSchema.pre('validate', function () {
  for (const batch of this.batches ?? []) {
    if (batch.manufacturedDate && batch.expiryDate <= batch.manufacturedDate) {
      this.invalidate(
        'batches',
        `Batch ${batch.batchNo} expiryDate must be after manufacturedDate`
      );
    }
  }
});

medicineSchema.index({ stockQty: 1, expiryDate: 1 });
medicineSchema.index({ batchNo: 1, expiryDate: 1 });
medicineSchema.index({ expiryDate: 1, isActive: 1 });
medicineSchema.index({ category: 1, name: 1 });
medicineSchema.index({ name: 'text', genericName: 'text' });

export const Medicine = mongoose.model<IMedicine>('Medicine', medicineSchema);
