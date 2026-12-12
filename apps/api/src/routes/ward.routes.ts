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
import { createServiceInvoice } from '../utils/serviceInvoice.js';

export const wardRouter = Router();

const admitSchema = z.object({
  patientId: z.string().min(10),
  assignedNurseName: z.string().optional(),
});

const baseVitalsSchema = z.object({
  patientId: z.string().trim().min(1, 'patientId is required'),
  systolicBP: z.number().min(50).max(260),
  diastolicBP: z.number().min(30).max(160),
  heartRate: z.number().min(25).max(240),
  spo2: z.number().min(50).max(100),
  temperature: z.number().min(30).max(45),
  respiratoryRate: z.number().min(5).max(60).optional(),
  notes: z.string().trim().optional(),
});

const vitalsSchema = z.preprocess((raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const body = raw as Record<string, unknown>;
  return {
    ...body,
    systolicBP: body.systolicBP ?? body.bpSystolic,
    diastolicBP: body.diastolicBP ?? body.bpDiastolic,
    temperature: body.temperature ?? body.temperatureC,
  };
}, baseVitalsSchema);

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

async function runWithTransactionFallback<T>(
  work: (txnSession?: mongoose.ClientSession) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    try {
      await session.withTransaction(async () => {
        result = await work(session);
      });
    } catch (err) {
      if (err instanceof ApiError || !isTransactionUnsupportedError(err)) {
        throw err;
      }
      result = await work();
    }
    return result;
  } finally {
    await session.endSession();
  }
}

wardRouter.post(
  '/beds/:id/admit',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST'),
  validateBody(admitSchema),
  asyncHandler(async (req, res) => {
    const updatedBed = await runWithTransactionFallback(async (txnSession) => {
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
      if (patient.careStatus === 'IPD') {
        throw new ApiError(409, 'PATIENT_ALREADY_ADMITTED', 'Patient already has an inpatient admission');
      }

      bed.status = 'OCCUPIED';
      bed.currentPatientId = patient._id as mongoose.Types.ObjectId;
      bed.admittedAt = new Date();
      bed.assignedNurseName = req.body.assignedNurseName ?? req.user?.fullName ?? 'On-Duty Nurse';
      await bed.save(txnSession ? { session: txnSession } : undefined);

      patient.careStatus = 'IPD';
      await patient.save(txnSession ? { session: txnSession } : undefined);
      return bed;
    });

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
  })
);

wardRouter.post(
  '/beds/:id/discharge',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE'),
  asyncHandler(async (req, res) => {
    const updatedBed = await runWithTransactionFallback(async (txnSession) => {
      const bedQuery = WardBed.findById(req.params.id);
      if (txnSession) bedQuery.session(txnSession);
      const bed = await bedQuery;
      if (!bed) throw new ApiError(404, 'BED_NOT_FOUND', 'Ward bed not found');
      if (bed.status !== 'OCCUPIED' && bed.status !== 'occupied') {
        throw new ApiError(409, 'BED_NOT_OCCUPIED', `Bed ${bed.bedCode} is currently ${bed.status}`);
      }

      if (bed.currentPatientId) {
        const patientQuery = Patient.findById(bed.currentPatientId);
        if (txnSession) patientQuery.session(txnSession);
        const patient = await patientQuery;
        if (patient) {
          if (bed.dailyRateMinor && bed.dailyRateMinor > 0 && bed.admittedAt) {
            const stayDays = Math.max(1, Math.ceil((Date.now() - bed.admittedAt.getTime()) / 86400_000));
            await createServiceInvoice({
              sourceKey: `bedstay:${bed._id}:${bed.admittedAt.getTime()}`,
              patientId: patient._id,
              departmentName: bed.wardName ?? bed.wardType,
              category: 'BED',
              description: `Bed stay ${bed.bedCode} (${stayDays} day${stayDays === 1 ? '' : 's'})`,
              quantity: stayDays,
              unitPriceMinor: bed.dailyRateMinor,
              recordedByName: req.user?.fullName ?? 'Nurse',
              session: txnSession,
            });
          }
          patient.careStatus = 'DISCHARGED';
          await patient.save(txnSession ? { session: txnSession } : undefined);
        }
      }

      bed.status = 'AVAILABLE';
      bed.currentPatientId = null;
      bed.admittedAt = null;
      bed.assignedNurseName = undefined;
      await bed.save(txnSession ? { session: txnSession } : undefined);
      return bed;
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
  })
);

wardRouter.get(
  '/vitals',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    const patientId = typeof req.query.patientId === 'string' ? req.query.patientId.trim() : '';
    if (patientId) filter.patientId = patientId;

    const rawLimit = Number(req.query.limit ?? 50);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(200, Math.floor(rawLimit)) : 50;

    const vitals = await VitalRecord.find(filter)
      .populate('patientId', 'mrn fullName gender bloodGroup careStatus')
      .populate('recordedBy', 'fullName role')
      .sort({ recordedAt: -1, createdAt: -1 })
      .limit(limit)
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
      bpSystolic: req.body.systolicBP,
      bpDiastolic: req.body.diastolicBP,
      temperatureC: req.body.temperature,
      recordedBy:
        req.user?.userId && mongoose.isValidObjectId(req.user.userId)
          ? req.user.userId
          : undefined,
      recordedByName: req.user?.fullName ?? 'Nurse',
    });

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Nurse',
      actorRole: req.user?.role ?? 'NURSE',
      action: 'RECORD_VITALS',
      entityType: 'VitalRecord',
      entityId: String(vital._id),
      summary: `Recorded vitals (BP ${vital.systolicBP}/${vital.diastolicBP}, SpO2 ${vital.spo2}%)`,
    });

    res.status(201).json({ data: vital });
  })
);
