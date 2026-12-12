import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { Appointment } from '../models/Appointment.js';
import { Doctor } from '../models/Doctor.js';
import { Patient } from '../models/Patient.js';
import { recordAudit } from '../utils/audit.js';
import {
  computeQueuePosition,
  isSlotAvailable,
} from '../utils/patientPortalMetrics.js';

export const appointmentRouter = Router();

const createAppointmentSchema = z.object({
  patientId: z.string().min(10).optional(),
  doctorId: z.string().min(10),
  scheduledAt: z.string().datetime(),
  slotLabel: z.string().trim().min(3).max(30),
  visitType: z.enum(['OPD', 'FOLLOW_UP', 'EMERGENCY', 'TELEMEDICINE']).default('OPD'),
  priority: z.enum(['NORMAL', 'URGENT', 'EMERGENCY']).default('NORMAL'),
  reason: z.string().min(3),
});

const statusSchema = z.object({
  status: z.enum([
    'SCHEDULED',
    'CHECKED_IN',
    'IN_CONSULTATION',
    'COMPLETED',
    'CANCELLED',
  ]),
});

const rescheduleSchema = z.object({
  scheduledAt: z.string().datetime(),
  slotLabel: z.string().trim().min(2).max(30),
});

const cancelApptSchema = z.object({
  reason: z.string().trim().min(3, 'Cancellation reason is required').max(300),
});

appointmentRouter.get(
  '/',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'PATIENT'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};

    if (req.user?.role === 'PATIENT' && !req.user.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Patient identity is not linked');
    }
    if (req.user?.role === 'PATIENT' && req.user.patientId) {
      filter.patientId = req.user.patientId;
    } else if (req.user?.role === 'DOCTOR') {
      if (!req.user.doctorId) {
        throw new ApiError(403, 'FORBIDDEN', 'Doctor identity is not linked');
      }
      filter.doctorId = req.user.doctorId;
    }

    if (req.query.status) {
      filter.status = String(req.query.status).toUpperCase();
    }
    if (req.query.visitType) {
      filter.visitType = String(req.query.visitType).toUpperCase();
    }
    if (req.query.priority) {
      filter.priority = String(req.query.priority).toUpperCase();
    }

    const appointments = await Appointment.find(filter)
      .populate(
        'patientId',
        'mrn fullName gender bloodGroup phone careStatus allergies'
      )
      .populate('doctorId', 'fullName specialization consultationFeeMinor')
      .populate('departmentId', 'name code')
      .sort({ scheduledAt: -1 })
      .lean();

    res.json({ data: appointments });
  })
);

appointmentRouter.post(
  '/',
  authenticate,
  requireRoles('ADMIN', 'RECEPTIONIST', 'DOCTOR', 'PATIENT'),
  validateBody(createAppointmentSchema),
  asyncHandler(async (req, res) => {
    const resolvedPatientId =
      req.user?.role === 'PATIENT' ? req.user.patientId : req.body.patientId;

    if (!resolvedPatientId) {
      throw new ApiError(400, 'PATIENT_REQUIRED', 'patientId is required');
    }

    const [patient, doctor] = await Promise.all([
      Patient.findById(resolvedPatientId),
      Doctor.findById(req.body.doctorId),
    ]);

    if (!patient) {
      throw new ApiError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
    }
    if (!doctor) {
      throw new ApiError(404, 'DOCTOR_NOT_FOUND', 'Doctor not found');
    }
    if (!doctor.available && req.body.visitType !== 'EMERGENCY') {
      throw new ApiError(
        422,
        'DOCTOR_UNAVAILABLE',
        `${doctor.fullName} is currently on leave`
      );
    }
    if (req.body.scheduledAt && new Date(req.body.scheduledAt).getTime() <= Date.now() && req.body.visitType !== 'EMERGENCY') {
      throw new ApiError(400, 'INVALID_APPOINTMENT_TIME', 'Appointment time must be in the future');
    }

    const conflictingAppointments = await Appointment.find({
      doctorId: doctor._id,
      status: { $nin: ['CANCELLED'] },
    })
      .select('doctorId scheduledAt slotLabel status')
      .lean();
    if (
      !isSlotAvailable(
        conflictingAppointments.map((item) => ({
          ...item,
          doctorId: String(item.doctorId),
        })),
        String(doctor._id),
        req.body.scheduledAt,
        req.body.slotLabel
      )
    ) {
      throw new ApiError(409, 'SLOT_UNAVAILABLE', 'Selected time slot is already booked');
    }

    const count = await Appointment.countDocuments();
    const tokenNumber = `TKN-${String(101 + count).padStart(4, '0')}`;

    const appointment = await Appointment.create({
      tokenNumber,
      patientId: patient._id,
      doctorId: doctor._id,
      departmentId: doctor.departmentId,
      scheduledAt: new Date(req.body.scheduledAt),
      slotLabel: req.body.slotLabel,
      visitType: req.body.visitType,
      priority: req.body.priority,
      reason: req.body.reason,
      status: req.body.visitType === 'EMERGENCY' ? 'CHECKED_IN' : 'SCHEDULED',
    });

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'System',
      actorRole: req.user?.role ?? 'RECEPTIONIST',
      action: 'BOOK_APPOINTMENT',
      entityType: 'Appointment',
      entityId: String(appointment._id),
      summary: `Booked ${tokenNumber} for ${patient.fullName} with ${doctor.fullName}`,
    });

    const populated = await Appointment.findById(appointment._id)
      .populate('patientId', 'mrn fullName gender bloodGroup phone')
      .populate('doctorId', 'fullName specialization')
      .populate('departmentId', 'name')
      .lean();

    res.status(201).json({ data: populated });
  })
);

appointmentRouter.patch(
  '/:id/status',
  authenticate,
  requireRoles('ADMIN', 'RECEPTIONIST', 'DOCTOR', 'NURSE'),
  validateBody(statusSchema),
  asyncHandler(async (req, res) => {
    const appt = await Appointment.findById(req.params.id);

    if (!appt) {
      throw new ApiError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found');
    }

    if (req.user?.role === 'DOCTOR' && String(appt.doctorId) !== req.user.doctorId) {
      throw new ApiError(403, 'FORBIDDEN', 'Doctors can only update their own appointments');
    }
    if (req.body.status === 'CHECKED_IN' && appt.status !== 'SCHEDULED') {
      throw new ApiError(409, 'INVALID_APPOINTMENT_TRANSITION', `Cannot check in an appointment with status ${appt.status}`);
    }
    if (req.body.status === 'IN_CONSULTATION' && appt.status !== 'CHECKED_IN') {
      throw new ApiError(409, 'INVALID_APPOINTMENT_TRANSITION', `Cannot start a consultation with status ${appt.status}`);
    }
    if (req.body.status === 'COMPLETED') {
      throw new ApiError(409, 'CONSULTATION_REQUIRED', 'Complete the appointment through the consultation workflow');
    }
    if (appt.status === 'COMPLETED' || appt.status === 'CANCELLED') {
      throw new ApiError(409, 'INVALID_APPOINTMENT_TRANSITION', `Cannot update an appointment with status ${appt.status}`);
    }

    appt.status = req.body.status;

    if (req.body.status === 'CHECKED_IN' && !appt.checkedInAt) {
      appt.checkedInAt = new Date();
    }

    await appt.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'System',
      actorRole: req.user?.role ?? 'STAFF',
      action: 'UPDATE_APPOINTMENT_STATUS',
      entityType: 'Appointment',
      entityId: String(appt._id),
      summary: `Appointment ${appt.tokenNumber} moved to ${appt.status}`,
    });

    res.json({ data: appt });
  })
);

appointmentRouter.get(
  '/my-queue',
  authenticate,
  requireRoles('PATIENT'),
  asyncHandler(async (req, res) => {
    if (!req.user?.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Patient identity not linked');
    }

    const myAppts = await Appointment.find({ patientId: req.user.patientId })
      .populate('doctorId', 'fullName specialization available')
      .populate('departmentId', 'name')
      .sort({ scheduledAt: -1 })
      .lean();

    const active = myAppts.find(
      (appointment) =>
        appointment.status === 'SCHEDULED' ||
        appointment.status === 'CHECKED_IN' ||
        appointment.status === 'IN_CONSULTATION'
    );

    let liveQueue = null;

    if (active) {
      const doctorId =
        (active.doctorId as unknown as { _id: unknown })?._id ??
        active.doctorId;

      const docQueue = await Appointment.find({
        doctorId,
        status: { $in: ['SCHEDULED', 'CHECKED_IN', 'IN_CONSULTATION'] },
      })
        .select('_id tokenNumber status scheduledAt')
        .lean();

      liveQueue = {
        appointment: active,
        ...computeQueuePosition(
          docQueue.map((appointment) => ({
            ...appointment,
            _id: String(appointment._id),
          })),
          String(active._id)
        ),
        lastUpdated: new Date().toISOString(),
      };
    }

    res.json({
      data: {
        liveQueue,
        history: myAppts.slice(0, 10),
      },
    });
  })
);

appointmentRouter.patch(
  '/:id/reschedule',
  authenticate,
  requireRoles('PATIENT', 'ADMIN', 'RECEPTIONIST'),
  validateBody(rescheduleSchema),
  asyncHandler(async (req, res) => {
    const appt = await Appointment.findById(req.params.id);

    if (!appt) {
      throw new ApiError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found');
    }

    if (
      req.user?.role === 'PATIENT' &&
      String(appt.patientId) !== req.user.patientId
    ) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Cannot reschedule another patient appointment'
      );
    }

    if (appt.status === 'COMPLETED' || appt.status === 'CANCELLED') {
      throw new ApiError(
        409,
        'NOT_RESCHEDULABLE',
        `Cannot reschedule appointment with status ${appt.status}`
      );
    }

    if (
      req.user?.role === 'DOCTOR' &&
      String(appt.doctorId) !== req.user.doctorId
    ) {
      throw new ApiError(403, 'FORBIDDEN', 'Doctors can only reschedule their own appointments');
    }

    const existing = await Appointment.find({
      doctorId: appt.doctorId,
      _id: { $ne: appt._id },
    })
      .select('doctorId scheduledAt slotLabel status')
      .lean();

    if (
      !isSlotAvailable(
        existing.map((appointment) => ({
          ...appointment,
          doctorId: String(appointment.doctorId),
        })),
        String(appt.doctorId),
        req.body.scheduledAt,
        req.body.slotLabel
      )
    ) {
      throw new ApiError(
        409,
        'SLOT_UNAVAILABLE',
        'Selected time slot is already booked'
      );
    }

    appt.scheduledAt = new Date(req.body.scheduledAt);
    appt.slotLabel = req.body.slotLabel;
    await appt.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Patient',
      actorRole: req.user?.role ?? 'PATIENT',
      action: 'RESCHEDULE_APPOINTMENT',
      entityType: 'Appointment',
      entityId: String(appt._id),
      summary: `Rescheduled ${appt.tokenNumber} to ${req.body.scheduledAt.slice(0, 10)} (${req.body.slotLabel})`,
    });

    res.json({ data: appt });
  })
);

appointmentRouter.post(
  '/:id/check-in',
  authenticate,
  requireRoles('PATIENT', 'RECEPTIONIST', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const appt = await Appointment.findById(req.params.id);

    if (!appt) {
      throw new ApiError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found');
    }

    if (
      req.user?.role === 'PATIENT' &&
      String(appt.patientId) !== req.user.patientId
    ) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Cannot check in for another patient appointment'
      );
    }

    if (appt.status === 'CHECKED_IN') {
      throw new ApiError(
        409,
        'ALREADY_CHECKED_IN',
        'Patient is already checked in'
      );
    }

    if (appt.status !== 'SCHEDULED') {
      throw new ApiError(
        409,
        'INVALID_CHECK_IN',
        `Cannot check in appointment with status ${appt.status}`
      );
    }

    appt.status = 'CHECKED_IN';
    await appt.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Patient',
      actorRole: req.user?.role ?? 'PATIENT',
      action: 'CHECK_IN_APPOINTMENT',
      entityType: 'Appointment',
      entityId: String(appt._id),
      summary: `Checked in for ${appt.tokenNumber}`,
    });

    res.json({ data: appt });
  })
);

appointmentRouter.post(
  '/:id/cancel',
  authenticate,
  requireRoles('PATIENT', 'ADMIN', 'RECEPTIONIST'),
  validateBody(cancelApptSchema),
  asyncHandler(async (req, res) => {
    const appt = await Appointment.findById(req.params.id);

    if (!appt) {
      throw new ApiError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found');
    }

    if (
      req.user?.role === 'PATIENT' &&
      String(appt.patientId) !== req.user.patientId
    ) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Cannot cancel another patient appointment'
      );
    }

    if (appt.status === 'COMPLETED' || appt.status === 'CANCELLED') {
      throw new ApiError(
        409,
        'NOT_CANCELLABLE',
        `Cannot cancel appointment with status ${appt.status}`
      );
    }

    appt.status = 'CANCELLED';
    await appt.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Patient',
      actorRole: req.user?.role ?? 'PATIENT',
      action: 'CANCEL_APPOINTMENT',
      entityType: 'Appointment',
      entityId: String(appt._id),
      summary: `Cancelled ${appt.tokenNumber}: ${req.body.reason}`,
    });

    res.json({ data: appt });
  })
);