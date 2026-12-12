import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { Medicine } from '../models/Medicine.js';
import { Prescription } from '../models/Prescription.js';
import { recordAudit } from '../utils/audit.js';
import { createServiceInvoice } from '../utils/serviceInvoice.js';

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
  requireRoles('ADMIN', 'DOCTOR', 'PHARMACIST'),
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
  requireRoles('ADMIN', 'DOCTOR', 'PHARMACIST', 'PATIENT'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.user?.role === 'PATIENT' && !req.user.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Patient identity is not linked');
    }
    if (req.user?.role === 'PATIENT' && req.user.patientId) {
      filter.patientId = req.user.patientId;
    } else if (req.user?.role === 'DOCTOR') {
      if (!req.user.doctorId) throw new ApiError(403, 'FORBIDDEN', 'Doctor identity is not linked');
      filter.doctorId = req.user.doctorId;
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

        const charges: Array<{ name: string; quantity: number; unitPriceMinor: number }> = [];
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
          charges.push({
            name: med.name,
            quantity: item.quantity,
            unitPriceMinor: med.unitPriceMinor,
          });
        }

        const totalMinor = charges.reduce((sum, item) => sum + item.quantity * item.unitPriceMinor, 0);
        if (totalMinor > 0) {
          await createServiceInvoice({
            sourceKey: `prescription:${rx._id}`,
            patientId: rx.patientId,
            departmentName: 'Pharmacy',
            category: 'PHARMACY',
            description: charges.map((item) => `${item.name} x${item.quantity}`).join(', '),
            quantity: 1,
            unitPriceMinor: totalMinor,
            recordedByName: req.user?.fullName ?? 'Pharmacist',
            session,
          });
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

import { generatePrescriptionPdfBuffer } from '../utils/invoicePdf.js';

pharmacyRouter.get(
  '/prescriptions/:id/pdf',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'PHARMACIST', 'PATIENT'),
  asyncHandler(async (req, res) => {
    const rx = await Prescription.findById(req.params.id)
      .populate('patientId', 'mrn fullName')
      .populate('doctorId', 'fullName')
      .lean();
    if (!rx) throw new ApiError(404, 'PRESCRIPTION_NOT_FOUND', 'Prescription not found');

    const patient = rx.patientId as unknown as { _id?: unknown; fullName?: string; mrn?: string } | null;
    if (req.user?.role === 'PATIENT' && !req.user.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Patient identity is not linked');
    }
    if (req.user?.role === 'PATIENT' && String(patient?._id) !== req.user.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Cannot download another patient prescription');
    }

    const doctor = rx.doctorId as unknown as { fullName?: string } | null;
    const pdf = generatePrescriptionPdfBuffer({
      rxNumber: rx.rxNumber,
      patientName: patient?.fullName ?? 'Unknown Patient',
      patientMrn: patient?.mrn ?? 'N/A',
      doctorName: doctor?.fullName ?? 'Attending Physician',
      status: rx.status,
      issuedDate: ((rx as unknown as { createdAt?: Date }).createdAt ?? new Date()).toISOString(),
      items: rx.items,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${rx.rxNumber}.pdf"`);
    res.send(pdf);
  })
);

pharmacyRouter.post(
  '/prescriptions/:id/refill',
  authenticate,
  requireRoles('PATIENT'),
  asyncHandler(async (req, res) => {
    const rx = await Prescription.findById(req.params.id).lean();
    if (!rx) throw new ApiError(404, 'PRESCRIPTION_NOT_FOUND', 'Prescription not found');

    if (String(rx.patientId) !== req.user?.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Cannot request refill for another patient prescription');
    }
    if (rx.status === 'CANCELLED') {
      throw new ApiError(409, 'REFILL_NOT_ALLOWED', 'Cannot request refill for a cancelled prescription');
    }

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Patient',
      actorRole: 'PATIENT',
      action: 'REQUEST_REFILL',
      entityType: 'Prescription',
      entityId: String(rx._id),
      summary: `Patient requested refill for ${rx.rxNumber}${req.body?.note ? `: ${String(req.body.note)}` : ''}`,
    });

    res.status(201).json({ data: { requested: true, rxNumber: rx.rxNumber, status: 'PENDING_APPROVAL' } });
  })
);
