import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { Medicine } from '../models/Medicine.js';
import { Prescription } from '../models/Prescription.js';
import { recordAudit } from '../utils/audit.js';

export const pharmacyRouter = Router();

const createMedicineSchema = z.object({
  sku: z.string().min(2),
  name: z.string().min(2),
  genericName: z.string().min(2),
  category: z.string().min(2),
  batchNo: z.string().min(2),
  expiryDate: z.string(),
  stockQty: z.number().int().min(0),
  reorderLevel: z.number().int().min(0).default(25),
  unitPriceMinor: z.number().int().min(0),
  manufacturer: z.string().min(2),
});

const restockSchema = z.object({
  addQty: z.number().int().min(1),
});

pharmacyRouter.get(
  '/medicines',
  authenticate,
  asyncHandler(async (_req, res) => {
    const medicines = await Medicine.find().sort({ name: 1 }).lean();
    res.json({ data: medicines });
  })
);

pharmacyRouter.post(
  '/medicines',
  authenticate,
  requireRoles('ADMIN', 'PHARMACIST'),
  validateBody(createMedicineSchema),
  asyncHandler(async (req, res) => {
    const med = await Medicine.create({
      ...req.body,
      expiryDate: new Date(req.body.expiryDate),
    });

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Pharmacist',
      actorRole: req.user?.role ?? 'PHARMACIST',
      action: 'ADD_MEDICINE',
      entityType: 'Medicine',
      entityId: String(med._id),
      summary: `Added ${med.name} (${med.sku}, qty ${med.stockQty})`,
    });

    res.status(201).json({ data: med });
  })
);

pharmacyRouter.patch(
  '/medicines/:id/restock',
  authenticate,
  requireRoles('ADMIN', 'PHARMACIST'),
  validateBody(restockSchema),
  asyncHandler(async (req, res) => {
    const med = await Medicine.findByIdAndUpdate(
      req.params.id,
      { $inc: { stockQty: req.body.addQty } },
      { new: true }
    );
    if (!med) throw new ApiError(404, 'MEDICINE_NOT_FOUND', 'Medicine not found');

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Pharmacist',
      actorRole: req.user?.role ?? 'PHARMACIST',
      action: 'RESTOCK_MEDICINE',
      entityType: 'Medicine',
      entityId: String(med._id),
      summary: `Restocked ${med.name} by +${req.body.addQty} (now ${med.stockQty})`,
    });

    res.json({ data: med });
  })
);

pharmacyRouter.get(
  '/prescriptions',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.user?.role === 'PATIENT' && req.user.patientId) {
      filter.patientId = req.user.patientId;
    }
    if (req.query.status) filter.status = req.query.status;

    const prescriptions = await Prescription.find(filter)
      .populate('patientId', 'mrn fullName phone')
      .populate('doctorId', 'fullName specialization')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ data: prescriptions });
  })
);

pharmacyRouter.post(
  '/prescriptions/:id/dispense',
  authenticate,
  requireRoles('ADMIN', 'PHARMACIST'),
  asyncHandler(async (req, res) => {
    const session = await mongoose.startSession();
    try {
      let updatedRx: unknown;
      await session.withTransaction(async () => {
        const rx = await Prescription.findById(req.params.id).session(session);
        if (!rx) throw new ApiError(404, 'PRESCRIPTION_NOT_FOUND', 'Prescription not found');
        if (rx.status !== 'PENDING') {
          throw new ApiError(409, 'ALREADY_PROCESSED', `Prescription is already ${rx.status}`);
        }

        for (const item of rx.items) {
          const med = await Medicine.findById(item.medicineId).session(session);
          if (!med) {
            throw new ApiError(404, 'MEDICINE_NOT_FOUND', `Medicine ${item.medicineName} not found`);
          }
          if (med.stockQty < item.quantity) {
            throw new ApiError(
              422,
              'INSUFFICIENT_STOCK',
              `Insufficient stock for ${med.name}: available ${med.stockQty}, required ${item.quantity}`
            );
          }
          med.stockQty -= item.quantity;
          await med.save({ session });
        }

        rx.status = 'DISPENSED';
        rx.dispensedByName = req.user?.fullName ?? 'Pharmacist';
        rx.dispensedAt = new Date();
        await rx.save({ session });
        updatedRx = rx;
      });

      await recordAudit({
        actorId: req.user?.userId,
        actorName: req.user?.fullName ?? 'Pharmacist',
        actorRole: req.user?.role ?? 'PHARMACIST',
        action: 'DISPENSE_PRESCRIPTION',
        entityType: 'Prescription',
        entityId: String(req.params.id),
        summary: `Dispensed prescription ${req.params.id}`,
      });

      res.json({ data: updatedRx });
    } finally {
      await session.endSession();
    }
  })
);
