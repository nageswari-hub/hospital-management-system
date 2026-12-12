import { Router } from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User, type UserRole } from '../models/User.js';
import { Doctor } from '../models/Doctor.js';
import { Patient } from '../models/Patient.js';
import { authenticate, signToken, type AuthPayload } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { recordAudit } from '../utils/audit.js';
import { env } from '../config/env.js';

export const authRouter = Router();

const legacyDemoEmails = new Set([
  'admin@medcorehms.com',
  'doctor@medcorehms.com',
  'doctor2@medcorehms.com',
  'doctor3@medcorehms.com',
  'nurse@medcorehms.com',
  'reception@medcorehms.com',
  'lab@medcorehms.com',
  'pharmacy@medcorehms.com',
  'billing@medcorehms.com',
  'patient@medcorehms.com',
]);

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(8)
    .max(128)
    .regex(/[a-z]/, 'New password must include a lowercase letter')
    .regex(/[A-Z]/, 'New password must include an uppercase letter')
    .regex(/\d/, 'New password must include a number'),
});

const demoLoginSchema = z.object({
  role: z.enum([
    'ADMIN',
    'DOCTOR',
    'NURSE',
    'RECEPTIONIST',
    'LAB_TECH',
    'PHARMACIST',
    'BILLING',
    'PATIENT',
  ]),
});

const registerPatientSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().email(),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[a-z]/, 'Password must include a lowercase letter')
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/\d/, 'Password must include a number'),
  phone: z.string().trim().regex(/^[+\d\s()-]{7,20}$/),
  dateOfBirth: z.string().date(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  address: z.string().trim().min(3).max(300),
  emergencyName: z.string().trim().min(2).max(120),
  emergencyRelation: z.string().trim().min(2).max(80),
  emergencyPhone: z.string().trim().regex(/^[+\d\s()-]{7,20}$/),
});

async function buildAuthResponse(user: {
  _id: unknown;
  email: string;
  fullName: string;
  role: UserRole;
}) {
  const userId = String(user._id);
  const [doctor, patient] = await Promise.all([
    user.role === 'DOCTOR' ? Doctor.findOne({ userId }).lean() : null,
    user.role === 'PATIENT' ? Patient.findOne({ userId }).lean() : null,
  ]);

  const payload: AuthPayload = {
    userId,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    doctorId: doctor ? String(doctor._id) : undefined,
    patientId: patient ? String(patient._id) : undefined,
  };

  return {
    token: signToken(payload),
    user: payload,
  };
}

authRouter.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user || user.status !== 'ACTIVE') {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or inactive account');
    }
    if (
      env.nodeEnv === 'production' &&
      (user.isDemo || legacyDemoEmails.has(normalizedEmail))
    ) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    user.lastLoginAt = new Date();
    await user.save();

    const authData = await buildAuthResponse(user);
    await recordAudit({
      actorId: user._id as never,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'LOGIN',
      entityType: 'User',
      entityId: String(user._id),
      summary: `${user.fullName} (${user.role}) signed in`,
    });

    res.json({ data: authData });
  })
);

authRouter.post(
  '/demo-login',
  validateBody(demoLoginSchema),
  asyncHandler(async (req, res) => {
    if (!env.enableDemoLogin) {
      throw new ApiError(403, 'DEMO_LOGIN_DISABLED', 'Demo login is disabled');
    }
    const { role } = req.body as { role: UserRole };
    const user = await User.findOne({ role, status: 'ACTIVE' }).sort({ createdAt: 1 });
    if (!user) {
      throw new ApiError(404, 'DEMO_USER_NOT_FOUND', `No active demo user found for role ${role}`);
    }

    user.lastLoginAt = new Date();
    await user.save();
    const authData = await buildAuthResponse(user);

    await recordAudit({
      actorId: user._id as never,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'DEMO_LOGIN',
      entityType: 'User',
      entityId: String(user._id),
      summary: `Demo session started for ${user.fullName} (${user.role})`,
    });

    res.json({ data: authData });
  })
);

authRouter.post(
  '/register-patient',
  validateBody(registerPatientSchema),
  asyncHandler(async (req, res) => {
    const data = req.body;
    const existing = await User.findOne({ email: data.email.toLowerCase() });
    if (existing) {
      throw new ApiError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(data.password, env.bcryptRounds);
    const session = await mongoose.startSession();
    let user: Awaited<ReturnType<typeof User.create>>[number] | undefined;
    let patient: Awaited<ReturnType<typeof Patient.create>>[number] | undefined;
    let mrn = '';
    try {
      await session.withTransaction(async () => {
        const [createdUser] = await User.create(
          [{
            email: data.email.toLowerCase(),
            passwordHash,
            fullName: data.fullName,
            role: 'PATIENT',
            phone: data.phone,
          }],
          { session }
        );
        user = createdUser;
        const count = await Patient.countDocuments().session(session);
        mrn = `MRN-${String(1001 + count).padStart(5, '0')}`;
        const [createdPatient] = await Patient.create(
          [{
            userId: createdUser._id,
            mrn,
            fullName: data.fullName,
            dateOfBirth: new Date(data.dateOfBirth),
            gender: data.gender,
            bloodGroup: data.bloodGroup,
            phone: data.phone,
            email: data.email.toLowerCase(),
            address: data.address,
            emergencyContact: {
              name: data.emergencyName,
              relation: data.emergencyRelation,
              phone: data.emergencyPhone,
            },
            careStatus: 'OPD',
          }],
          { session }
        );
        patient = createdPatient;
      });
    } finally {
      await session.endSession();
    }

    if (!user || !patient) throw new ApiError(500, 'REGISTRATION_FAILED', 'Unable to create the patient account');

    const authData = await buildAuthResponse(user);
    await recordAudit({
      actorId: user._id as never,
      actorName: user.fullName,
      actorRole: 'PATIENT',
      action: 'REGISTER_PATIENT',
      entityType: 'Patient',
      entityId: String(patient._id),
      summary: `Self-registered patient ${patient.fullName} (${mrn})`,
    });

    res.status(201).json({ data: authData });
  })
);

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({ data: req.user });
  })
);

authRouter.put(
  '/password',
  authenticate,
  validateBody(passwordSchema),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user?.userId);
    if (!user || user.status !== 'ACTIVE') {
      throw new ApiError(401, 'SESSION_INVALID', 'Your account is no longer active');
    }
    if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) {
      throw new ApiError(400, 'CURRENT_PASSWORD_INVALID', 'Current password is incorrect');
    }
    if (await bcrypt.compare(req.body.newPassword, user.passwordHash)) {
      throw new ApiError(400, 'PASSWORD_UNCHANGED', 'Choose a password different from your current password');
    }

    user.passwordHash = await bcrypt.hash(req.body.newPassword, env.bcryptRounds);
    await user.save();
    await recordAudit({
      actorId: user._id as never,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'CHANGE_PASSWORD',
      entityType: 'User',
      entityId: String(user._id),
      summary: `${user.fullName} changed their password`,
    });
    res.json({ data: { updated: true } });
  })
);

authRouter.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'User',
      actorRole: req.user?.role ?? 'UNKNOWN',
      action: 'LOGOUT',
      entityType: 'User',
      entityId: req.user?.userId ?? 'unknown',
      summary: `${req.user?.fullName ?? 'User'} (${req.user?.role}) signed out`,
    });

    res.json({ data: { signedOut: true } });
  })
);
