import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { WardBed } from '../models/WardBed.js';
import { Patient } from '../models/Patient.js';
import { VitalRecord } from '../models/VitalRecord.js';
import { recordAudit } from '../utils/audit.js';

export const wardRouter = Router();

const admitSchema = z.object({
  patientId: z.string().min(10),
  assignedNurseName: z.string().optional(),
});

const vitalsSchema = z.object({
  patientId: z.string().min(10),
  bpSystolic: z.number().min(40).max(300),
  bpDiastolic: z.number().min(20).max(200),
  heartRate: z.number().min(20).max(250),
  spo2: z.number().min(50).max(100),
  temperatureC: z.number().min(30).max(45),
  respiratoryRate: z.number().min(5).max(60),
  notes: z.string().optional(),
});

wardRouter.get(
  '/beds',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'BILLING'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    const wardType = typeof req.query.wardType === 'string' ? req.query.wardType.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    if (wardType) {
      const titleCase = wardType.charAt(0).toUpperCase() + wardType.slice(1).toLowerCase();
      filter.wardType = {
        $in: Array.from(new Set([wardType, wardType.toUpperCase(), wardType.toLowerCase(), titleCase])),
      };
    }
    if (status) {
      filter.status = {
        $in: Array.from(new Set([status, status.toUpperCase(), status.toLowerCase()])),
      };
    }

    const beds = await WardBed.find(filter)
      .populate('currentPatientId', 'mrn fullName dateOfBirth gender bloodGroup careStatus phone')
      .sort({ bedCode: 1 })
      .lean();
    res.json({ data: beds });
  })
);

function isTransactionUnsupportedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: number; codeName?: string; message?: string };
  if (e.code === 20 || e.codeName === 'IllegalOperation') return true;
  const msg = e.message ?? '';
  return (
    msg.includes('Transaction numbers are only allowed on a replica set') ||
    msg.includes('Sessions are not supported') ||
    msg.includes('does not support transactions')
  );
}

wardRouter.post(
  '/beds/:id/admit',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST'),
  validateBody(admitSchema),
  asyncHandler(async (req, res) => {
    const session = await mongoose.startSession();
    try {
      let updatedBed: unknown;
      const executeAdmit = async (txnSession?: mongoose.ClientSession) => {
        const bedQuery = WardBed.findById(req.params.id);
        if (txnSession) bedQuery.session(txnSession);
        const bed = await bedQuery;
        if (!bed) throw new ApiError(404, 'BED_NOT_FOUND', 'Ward bed not found');
        if (bed.status !== 'AVAILABLE' && bed.status !== 'available' && bed.status !== 'RESERVED') {
          throw new ApiError(409, 'BED_OCCUPIED', `Bed ${bed.bedCode} is currently ${bed.status}`);
        }

        const patientQuery = Patient.findById(req.body.patientId);
        if (txnSession) patientQuery.session(txnSession);
        const patient = await patientQuery;
        if (!patient) throw new ApiError(404, 'PATIENT_NOT_FOUND', 'Patient not found');

        bed.status = 'OCCUPIED';
        bed.currentPatientId = patient._id as mongoose.Types.ObjectId;
        bed.admittedAt = new Date();
        bed.assignedNurseName = req.body.assignedNurseName ?? req.user?.fullName ?? 'On-Duty Nurse';
        await bed.save(txnSession ? { session: txnSession } : undefined);

        patient.careStatus = 'IPD';
        await patient.save(txnSession ? { session: txnSession } : undefined);
        return bed;
      };

      try {
        await session.withTransaction(async () => {
          updatedBed = await executeAdmit(session);
        });
      } catch (err) {
        if (err instanceof ApiError || !isTransactionUnsupportedError(err)) {
          throw err;
        }
        updatedBed = await executeAdmit();
      }

      await recordAudit({
        actorId: req.user?.userId,
        actorName: req.user?.fullName ?? 'Nurse',
        actorRole: req.user?.role ?? 'NURSE',
        action: 'ADMIT_PATIENT_TO_BED',
        entityType: 'WardBed',
        entityId: String(req.params.id),
        summary: `Admitted patient ${req.body.patientId} to bed`,
      });

      res.json({ data: updatedBed });
    } finally {
      await session.endSession();
    }
  })
);

wardRouter.post(
  '/beds/:id/discharge',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE'),
  asyncHandler(async (req, res) => {
    const session = await mongoose.startSession();
    try {
      let updatedBed: unknown;
      await session.withTransaction(async () => {
        const bed = await WardBed.findById(req.params.id).session(session);
        if (!bed) throw new ApiError(404, 'BED_NOT_FOUND', 'Ward bed not found');
        if (bed.status !== 'OCCUPIED' || !bed.currentPatientId) {
          throw new ApiError(422, 'BED_NOT_OCCUPIED', 'Bed is not currently occupied');
        }

        const patient = await Patient.findById(bed.currentPatientId).session(session);
        if (patient) {
          patient.careStatus = 'DISCHARGED';
          await patient.save({ session });
        }

        bed.status = 'AVAILABLE';
        bed.currentPatientId = null;
        bed.admittedAt = null;
        bed.assignedNurseName = undefined;
        await bed.save({ session });
        updatedBed = bed;
      });

      await recordAudit({
        actorId: req.user?.userId,
        actorName: req.user?.fullName ?? 'Nurse',
        actorRole: req.user?.role ?? 'NURSE',
        action: 'DISCHARGE_BED',
        entityType: 'WardBed',
        entityId: String(req.params.id),
        summary: `Discharged patient and freed bed`,
      });

      res.json({ data: updatedBed });
    } finally {
      await session.endSession();
    }
  })
);

wardRouter.get(
  '/vitals',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE'),
  asyncHandler(async (req, res) => {
    const filter = req.query.patientId ? { patientId: req.query.patientId } : {};
    const vitals = await VitalRecord.find(filter)
      .populate('patientId', 'mrn fullName careStatus')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ data: vitals });
  })
);

wardRouter.post(
  '/vitals',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE'),
  validateBody(vitalsSchema),
  asyncHandler(async (req, res) => {
    const vital = await VitalRecord.create({
      ...req.body,
      recordedByName: req.user?.fullName ?? 'Nurse',
    });

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Nurse',
      actorRole: req.user?.role ?? 'NURSE',
      action: 'RECORD_VITALS',
      entityType: 'VitalRecord',
      entityId: String(vital._id),
      summary: `Recorded vitals (BP ${vital.bpSystolic}/${vital.bpDiastolic}, SpO2 ${vital.spo2}%)`,
    });

    res.status(201).json({ data: vital });
  })
);
