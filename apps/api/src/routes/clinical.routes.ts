import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { Appointment } from '../models/Appointment.js';
import { Consultation } from '../models/Consultation.js';
import { Prescription } from '../models/Prescription.js';
import { LabOrder } from '../models/LabOrder.js';
import { Medicine } from '../models/Medicine.js';
import { recordAudit } from '../utils/audit.js';

export const clinicalRouter = Router();

const consultationSchema = z.object({
  appointmentId: z.string().min(10),
  chiefComplaint: z.string().min(2),
  clinicalNotes: z.string().min(2),
  diagnosisCode: z.string().min(2),
  diagnosisName: z.string().min(2),
  followUpDate: z.string().optional(),
  prescriptionItems: z
    .array(
      z.object({
        medicineId: z.string().min(10),
        dosage: z.string().min(1),
        frequency: z.string().min(1),
        durationDays: z.number().int().min(1),
        quantity: z.number().int().min(1),
        instructions: z.string().optional(),
      })
    )
    .optional(),
  labTests: z
    .array(
      z.object({
        testName: z.string().min(2),
        category: z.enum(['HEMATOLOGY', 'BIOCHEMISTRY', 'RADIOLOGY', 'MICROBIOLOGY', 'CARDIOLOGY']),
        priority: z.enum(['ROUTINE', 'STAT']).default('ROUTINE'),
        priceMinor: z.number().int().min(0).default(50000),
      })
    )
    .optional(),
});

clinicalRouter.get(
  '/consultations',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      filter.status = req.query.status.trim();
    }
    if (typeof req.query.doctorId === 'string' && req.query.doctorId.trim()) {
      filter.doctorId = req.query.doctorId.trim();
    }
    if (typeof req.query.patientId === 'string' && req.query.patientId.trim()) {
      filter.patientId = req.query.patientId.trim();
    }

    const consultations = await Consultation.find(filter)
      .populate('patientId', 'mrn fullName bloodGroup')
      .populate('doctorId', 'fullName specialization')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ data: consultations });
  })
);

clinicalRouter.post(
  '/consultations',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR'),
  validateBody(consultationSchema),
  asyncHandler(async (req, res) => {
    const body = req.body;
    const appointment = await Appointment.findById(body.appointmentId);
    if (!appointment) {
      throw new ApiError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found');
    }

    const session = await mongoose.startSession();
    try {
      let createdConsultation: unknown;
      let createdRx: unknown = null;
      const createdLabOrders: unknown[] = [];

      await session.withTransaction(async () => {
        const [consultation] = await Consultation.create(
          [
            {
              appointmentId: appointment._id,
              patientId: appointment.patientId,
              doctorId: appointment.doctorId,
              chiefComplaint: body.chiefComplaint,
              clinicalNotes: body.clinicalNotes,
              diagnosisCode: body.diagnosisCode,
              diagnosisName: body.diagnosisName,
              followUpDate: body.followUpDate ? new Date(body.followUpDate) : undefined,
            },
          ],
          { session }
        );
        createdConsultation = consultation;

        if (body.prescriptionItems && body.prescriptionItems.length > 0) {
          const medIds = body.prescriptionItems.map((i: { medicineId: string }) => i.medicineId);
          const meds = await Medicine.find({ _id: { $in: medIds } }).session(session);
          const medMap = new Map(meds.map((m) => [String(m._id), m]));

          const items = body.prescriptionItems.map(
            (i: {
              medicineId: string;
              dosage: string;
              frequency: string;
              durationDays: number;
              quantity: number;
              instructions?: string;
            }) => {
              const med = medMap.get(i.medicineId);
              if (!med) throw new ApiError(404, 'MEDICINE_NOT_FOUND', `Medicine ${i.medicineId} not found`);
              return {
                medicineId: med._id,
                medicineName: med.name,
                dosage: i.dosage,
                frequency: i.frequency,
                durationDays: i.durationDays,
                quantity: i.quantity,
                instructions: i.instructions,
              };
            }
          );

          const rxCount = await Prescription.countDocuments().session(session);
          const [rx] = await Prescription.create(
            [
              {
                rxNumber: `RX-${String(2001 + rxCount).padStart(5, '0')}`,
                patientId: appointment.patientId,
                doctorId: appointment.doctorId,
                consultationId: consultation._id,
                items,
                status: 'PENDING',
              },
            ],
            { session }
          );
          createdRx = rx;
        }

        if (body.labTests && body.labTests.length > 0) {
          let labCount = await LabOrder.countDocuments().session(session);
          for (const test of body.labTests) {
            labCount += 1;
            const [order] = await LabOrder.create(
              [
                {
                  orderCode: `LAB-${String(3001 + labCount).padStart(5, '0')}`,
                  patientId: appointment.patientId,
                  doctorId: appointment.doctorId,
                  testName: test.testName,
                  category: test.category,
                  priority: test.priority,
                  priceMinor: test.priceMinor,
                  sampleStatus: 'ORDERED',
                  flag: 'PENDING',
                },
              ],
              { session }
            );
            createdLabOrders.push(order);
          }
        }

        appointment.status = 'COMPLETED';
        await appointment.save({ session });
      });

      await recordAudit({
        actorId: req.user?.userId,
        actorName: req.user?.fullName ?? 'Doctor',
        actorRole: req.user?.role ?? 'DOCTOR',
        action: 'COMPLETE_CONSULTATION',
        entityType: 'Consultation',
        entityId: String((createdConsultation as { _id: unknown })._id),
        summary: `Completed consultation for ${appointment.tokenNumber} (${body.diagnosisCode}: ${body.diagnosisName})`,
      });

      res.status(201).json({
        data: {
          consultation: createdConsultation,
          prescription: createdRx,
          labOrders: createdLabOrders,
        },
      });
    } finally {
      await session.endSession();
    }
  })
);
