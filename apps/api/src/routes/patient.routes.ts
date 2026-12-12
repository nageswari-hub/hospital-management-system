import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { Patient, type IPatient } from '../models/Patient.js';
import { Appointment } from '../models/Appointment.js';
import { Consultation } from '../models/Consultation.js';
import { VitalRecord } from '../models/VitalRecord.js';
import { LabOrder } from '../models/LabOrder.js';
import { Prescription } from '../models/Prescription.js';
import { Invoice } from '../models/Invoice.js';
import { PatientSupportRequest } from '../models/PatientSupportRequest.js';
import { User } from '../models/User.js';
import { recordAudit } from '../utils/audit.js';

export const patientRouter = Router();

const createPatientSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  dateOfBirth: z.string().date(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  phone: z.string().trim().regex(/^[+\d\s()-]{7,20}$/),
  email: z.string().email().optional(),
  address: z.string().trim().min(3).max(300),
  allergies: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
  emergencyContact: z.object({
    name: z.string().min(2),
    relation: z.string().min(2),
    phone: z.string().min(7),
  }),
  insurance: z
    .object({
      provider: z.string(),
      policyNumber: z.string(),
    })
    .optional(),
  careStatus: z.enum(['OPD', 'IPD', 'DISCHARGED']).optional(),
});

const careStatusSchema = z.object({
  careStatus: z.enum(['OPD', 'IPD', 'DISCHARGED']),
});

const myProfileSchema = z.object({
  fullName: z.string().trim().min(2).optional(),
  phone: z.string().trim().min(7).optional(),
  email: z.string().email().optional().or(z.literal('')),
  address: z.string().trim().min(3).optional(),
  emergencyContact: z
    .object({
      name: z.string().trim().min(2),
      relation: z.string().trim().min(2),
      phone: z.string().trim().min(7),
    })
    .optional(),
  insurance: z
    .object({
      provider: z.string().trim().min(2),
      policyNumber: z.string().trim().min(2),
    })
    .optional(),
});

const supportRequestSchema = z.object({
  category: z.enum(['APPOINTMENT', 'BILLING', 'MEDICAL_RECORD', 'OTHER']),
  subject: z.string().trim().min(3).max(120),
  message: z.string().trim().min(10).max(2000),
});

patientRouter.get(
  '/support-requests',
  authenticate,
  requireRoles('PATIENT'),
  asyncHandler(async (req, res) => {
    if (!req.user?.patientId) throw new ApiError(403, 'FORBIDDEN', 'Patient identity is not linked');
    const requests = await PatientSupportRequest.find({ patientId: req.user.patientId })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ data: requests });
  })
);

patientRouter.post(
  '/support-requests',
  authenticate,
  requireRoles('PATIENT'),
  validateBody(supportRequestSchema),
  asyncHandler(async (req, res) => {
    if (!req.user?.patientId) throw new ApiError(403, 'FORBIDDEN', 'Patient identity is not linked');
    const request = await PatientSupportRequest.create({
      ...req.body,
      patientId: req.user.patientId,
    });
    await recordAudit({
      actorId: req.user.userId,
      actorName: req.user.fullName,
      actorRole: 'PATIENT',
      action: 'CREATE_PATIENT_SUPPORT_REQUEST',
      entityType: 'PatientSupportRequest',
      entityId: String(request._id),
      summary: `Opened patient support request: ${request.subject}`,
    });
    res.status(201).json({ data: request });
  })
);

patientRouter.patch(
  '/my-profile',
  authenticate,
  requireRoles('PATIENT'),
  validateBody(myProfileSchema),
  asyncHandler(async (req, res) => {
    if (!req.user?.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Patient identity not linked');
    }

    const session = await mongoose.startSession();
    let patient: IPatient | null = null;
    try {
      patient = (await session.withTransaction(async () => {
        const profile = await Patient.findById(req.user?.patientId).session(session);
        const user = await User.findById(req.user?.userId).session(session);
        if (!profile) throw new ApiError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
        if (!user || user.status !== 'ACTIVE') {
          throw new ApiError(401, 'SESSION_INVALID', 'Your account is no longer active');
        }
        if (req.body.email && req.body.email.toLowerCase() !== user.email) {
          const existingUser = await User.findOne({
            email: req.body.email.toLowerCase(),
            _id: { $ne: user._id },
          }).session(session);
          if (existingUser) throw new ApiError(409, 'EMAIL_IN_USE', 'That email address is already in use');
          user.email = req.body.email.toLowerCase();
        }
        if (req.body.fullName) user.fullName = req.body.fullName;
        if (req.body.phone) user.phone = req.body.phone;
        profile.set(req.body);
        if (req.body.email) profile.email = req.body.email.toLowerCase();
        await Promise.all([profile.save({ session }), user.save({ session })]);
        return profile;
      })) ?? null;
    } finally {
      await session.endSession();
    }
    if (!patient) throw new ApiError(404, 'PATIENT_NOT_FOUND', 'Patient not found');

    await recordAudit({
      actorId: req.user.userId,
      actorName: req.user.fullName ?? 'Patient',
      actorRole: 'PATIENT',
      action: 'UPDATE_PATIENT_PROFILE',
      entityType: 'Patient',
      entityId: String(patient._id),
      summary: `Patient ${patient.mrn} updated profile details`,
    });

    res.json({ data: patient });
  })
);

patientRouter.get(
  '/',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECH', 'PHARMACIST', 'BILLING'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.q ?? '').trim();
    const status = String(req.query.status ?? '').trim().toUpperCase();
    const bloodGroup = String(req.query.bloodGroup ?? '').trim().toUpperCase();
    const gender = String(req.query.gender ?? '').trim().toUpperCase();

    const filter: Record<string, unknown> = {};
    if (status) filter.careStatus = status;
    if (bloodGroup) filter.bloodGroup = bloodGroup;
    if (gender) filter.gender = gender;
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { mrn: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const patients = await Patient.find(filter)
      .populate('primaryDoctorId', 'fullName specialization')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ data: patients });
  })
);

patientRouter.post(
  '/',
  authenticate,
  requireRoles('ADMIN', 'RECEPTIONIST', 'DOCTOR'),
  validateBody(createPatientSchema),
  asyncHandler(async (req, res) => {
    const count = await Patient.countDocuments();
    const mrn = `MRN-${String(1001 + count + Math.floor(Math.random() * 10)).padStart(5, '0')}`;

    const patient = await Patient.create({
      ...req.body,
      mrn,
      email: req.body.email || undefined,
      dateOfBirth: new Date(req.body.dateOfBirth),
    });

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'System',
      actorRole: req.user?.role ?? 'RECEPTIONIST',
      action: 'CREATE_PATIENT',
      entityType: 'Patient',
      entityId: String(patient._id),
      summary: `Registered patient ${patient.fullName} (${patient.mrn})`,
    });

    res.status(201).json({ data: patient });
  })
);

patientRouter.get(
  '/my-portal',
  authenticate,
  requireRoles('PATIENT'),
  asyncHandler(async (req, res) => {
    const patient =
      (req.user?.patientId ? await Patient.findById(req.user.patientId).lean() : null) ??
      (await Patient.findOne({ userId: req.user?.userId }).lean()) ??
      (await Patient.findOne({ email: req.user?.email }).lean());

    if (!patient) {
      throw new ApiError(404, 'PATIENT_NOT_FOUND', 'Patient profile not linked to this account');
    }

    const [appointments, consultations, vitals, labOrders, prescriptions, invoices] = await Promise.all([
      Appointment.find({ patientId: patient._id })
        .populate('doctorId', 'fullName specialization')
        .populate('departmentId', 'name')
        .sort({ scheduledAt: -1 })
        .lean(),
      Consultation.find({ patientId: patient._id })
        .populate('doctorId', 'fullName specialization')
        .sort({ createdAt: -1 })
        .lean(),
      VitalRecord.find({ patientId: patient._id }).sort({ createdAt: -1 }).limit(10).lean(),
      LabOrder.find({ patientId: patient._id }).sort({ createdAt: -1 }).lean(),
      Prescription.find({ patientId: patient._id })
        .populate('doctorId', 'fullName')
        .sort({ createdAt: -1 })
        .lean(),
      Invoice.find({ patientId: patient._id }).sort({ createdAt: -1 }).lean(),
    ]);

    res.json({
      data: {
        patient,
        appointments,
        consultations,
        vitals,
        labOrders,
        prescriptions,
        invoices,
      },
    });
  })
);

patientRouter.get(
  '/:id',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECH', 'PHARMACIST', 'BILLING', 'PATIENT'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (req.user?.role === 'PATIENT' && (!req.user.patientId || req.user.patientId !== id)) {
      throw new ApiError(403, 'FORBIDDEN', 'Patients can only view their own medical records');
    }

    const patient = await Patient.findById(id).populate('primaryDoctorId', 'fullName specialization').lean();
    if (!patient) {
      throw new ApiError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
    }

    const [appointments, consultations, vitals, labOrders, prescriptions, invoices] = await Promise.all([
      Appointment.find({ patientId: id }).populate('doctorId', 'fullName').sort({ scheduledAt: -1 }).lean(),
      Consultation.find({ patientId: id }).populate('doctorId', 'fullName').sort({ createdAt: -1 }).lean(),
      VitalRecord.find({ patientId: id }).sort({ createdAt: -1 }).limit(10).lean(),
      LabOrder.find({ patientId: id }).sort({ createdAt: -1 }).lean(),
      Prescription.find({ patientId: id }).populate('doctorId', 'fullName').sort({ createdAt: -1 }).lean(),
      Invoice.find({ patientId: id }).sort({ createdAt: -1 }).lean(),
    ]);

    res.json({
      data: { patient, appointments, consultations, vitals, labOrders, prescriptions, invoices },
    });
  })
);

patientRouter.patch(
  '/:id/care-status',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST'),
  validateBody(careStatusSchema),
  asyncHandler(async (req, res) => {
    const patient = await Patient.findByIdAndUpdate(
      req.params.id,
      { careStatus: req.body.careStatus },
      { new: true }
    );
    if (!patient) throw new ApiError(404, 'PATIENT_NOT_FOUND', 'Patient not found');

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Staff',
      actorRole: req.user?.role ?? 'RECEPTIONIST',
      action: 'UPDATE_CARE_STATUS',
      entityType: 'Patient',
      entityId: String(patient._id),
      summary: `Updated ${patient.mrn} careStatus to ${patient.careStatus}`,
    });

    res.json({ data: patient });
  })
);

import { buildMedicalTimeline } from '../utils/patientPortalMetrics.js';

patientRouter.get(
  '/my-records',
  authenticate,
  requireRoles('PATIENT'),
  asyncHandler(async (req, res) => {
    if (!req.user?.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Patient identity not linked');
    }

    const [patient, consultations, labOrders, prescriptions] = await Promise.all([
      Patient.findById(req.user.patientId).lean(),
      Consultation.find({ patientId: req.user.patientId })
        .populate('doctorId', 'fullName specialization')
        .sort({ createdAt: -1 })
        .lean(),
      LabOrder.find({ patientId: req.user.patientId }).sort({ createdAt: -1 }).lean(),
      Prescription.find({ patientId: req.user.patientId }).sort({ createdAt: -1 }).lean(),
    ]);

    if (!patient) throw new ApiError(404, 'PATIENT_NOT_FOUND', 'Patient not found');

    const timeline = buildMedicalTimeline(
      consultations.map((c) => ({
        _id: String(c._id),
        diagnosis: (c as unknown as { diagnosis?: string }).diagnosis,
        notes: (c as unknown as { notes?: string }).notes,
        createdAt: (c as unknown as { createdAt?: Date }).createdAt ?? new Date(),
      })),
      labOrders.map((l) => ({
        _id: String(l._id),
        testName: l.testName,
        sampleStatus: l.sampleStatus,
        createdAt: (l as unknown as { createdAt?: Date }).createdAt ?? new Date(),
      })),
      prescriptions.map((p) => ({
        _id: String(p._id),
        rxNumber: p.rxNumber,
        status: p.status,
        createdAt: (p as unknown as { createdAt?: Date }).createdAt ?? new Date(),
      }))
    );

    res.json({
      data: {
        patient,
        consultations,
        labOrders,
        prescriptions,
        timeline,
      },
    });
  })
);
