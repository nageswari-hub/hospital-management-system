import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { Department } from '../models/Department.js';
import { Doctor } from '../models/Doctor.js';
import { User } from '../models/User.js';
import { AuditLog } from '../models/AuditLog.js';
import { recordAudit } from '../utils/audit.js';
import { PatientSupportRequest } from '../models/PatientSupportRequest.js';

export const adminRouter = Router();

const departmentSchema = z.object({
  code: z.string().min(2),
  name: z.string().min(2),
  floor: z.string().min(1),
  headDoctorName: z.string().optional(),
  phoneExtension: z.string().optional(),
});

const supportStatusSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']),
});

adminRouter.get(
  '/support-requests',
  authenticate,
  requireRoles('ADMIN'),
  asyncHandler(async (_req, res) => {
    const requests = await PatientSupportRequest.find()
      .populate('patientId', 'mrn fullName')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ data: requests });
  })
);

adminRouter.patch(
  '/support-requests/:id',
  authenticate,
  requireRoles('ADMIN'),
  validateBody(supportStatusSchema),
  asyncHandler(async (req, res) => {
    const request = await PatientSupportRequest.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status },
      { new: true, runValidators: true }
    );
    if (!request) throw new ApiError(404, 'SUPPORT_REQUEST_NOT_FOUND', 'Support request not found');
    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Admin',
      actorRole: 'ADMIN',
      action: 'UPDATE_SUPPORT_REQUEST',
      entityType: 'PatientSupportRequest',
      entityId: String(request._id),
      summary: `Updated support request to ${request.status}`,
    });
    res.json({ data: request });
  })
);

adminRouter.get(
  '/departments',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECH', 'PHARMACIST', 'BILLING', 'PATIENT'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.query.active !== undefined) filter.active = req.query.active === 'true';

    const departments = await Department.find(filter).sort({ name: 1 }).lean();
    res.json({ data: departments });
  })
);

adminRouter.post(
  '/departments',
  authenticate,
  requireRoles('ADMIN'),
  validateBody(departmentSchema),
  asyncHandler(async (req, res) => {
    const dept = await Department.create(req.body);
    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Admin',
      actorRole: 'ADMIN',
      action: 'CREATE_DEPARTMENT',
      entityType: 'Department',
      entityId: String(dept._id),
      summary: `Created department ${dept.name} (${dept.code})`,
    });
    res.status(201).json({ data: dept });
  })
);

adminRouter.patch(
  '/departments/:id/toggle',
  authenticate,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const dept = await Department.findById(req.params.id);
    if (!dept) throw new ApiError(404, 'DEPARTMENT_NOT_FOUND', 'Department not found');

    dept.active = !dept.active;
    await dept.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Admin',
      actorRole: 'ADMIN',
      action: 'TOGGLE_DEPARTMENT_STATUS',
      entityType: 'Department',
      entityId: String(dept._id),
      summary: `Set department ${dept.code} active=${dept.active}`,
    });

    res.json({ data: dept });
  })
);

adminRouter.get(
  '/doctors',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECH', 'PHARMACIST', 'BILLING', 'PATIENT'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.query.departmentId) filter.departmentId = String(req.query.departmentId);
    if (req.query.available !== undefined) filter.available = req.query.available === 'true';

    const doctors = await Doctor.find(filter).populate('departmentId', 'name code floor').sort({ fullName: 1 }).lean();
    res.json({ data: doctors });
  })
);

adminRouter.patch(
  '/doctors/:id/availability',
  authenticate,
  requireRoles('ADMIN', 'RECEPTIONIST'),
  asyncHandler(async (req, res) => {
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) throw new ApiError(404, 'DOCTOR_NOT_FOUND', 'Doctor not found');

    doctor.available = !doctor.available;
    await doctor.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Staff',
      actorRole: req.user?.role ?? 'ADMIN',
      action: 'TOGGLE_DOCTOR_AVAILABILITY',
      entityType: 'Doctor',
      entityId: String(doctor._id),
      summary: `Set ${doctor.fullName} available=${doctor.available}`,
    });

    res.json({ data: doctor });
  })
);

adminRouter.get(
  '/users',
  authenticate,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.query.role) filter.role = String(req.query.role).toUpperCase();
    if (req.query.status) filter.status = String(req.query.status).toUpperCase();

    const users = await User.find(filter, { passwordHash: 0 })
      .populate('departmentId', 'name')
      .sort({ role: 1, fullName: 1 })
      .lean();
    res.json({ data: users });
  })
);

adminRouter.patch(
  '/users/:id/toggle',
  authenticate,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
    user.status = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    await user.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Admin',
      actorRole: 'ADMIN',
      action: 'TOGGLE_USER_STATUS',
      entityType: 'User',
      entityId: String(user._id),
      summary: `Set ${user.email} status to ${user.status}`,
    });

    res.json({
      data: {
        _id: user._id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        status: user.status,
      },
    });
  })
);

adminRouter.get(
  '/audit-logs',
  authenticate,
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const limit = Math.min(100, Number(req.query.limit ?? 40));
    const filter: Record<string, unknown> = {};
    if (req.query.action) filter.action = String(req.query.action).toUpperCase();
    if (req.query.entityType) filter.entityType = String(req.query.entityType);

    const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
    res.json({ data: logs });
  })
);
