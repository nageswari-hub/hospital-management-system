import { Router } from 'express';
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

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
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
  fullName: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().min(7),
  dateOfBirth: z.string(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  address: z.string().min(3),
  emergencyName: z.string().min(2),
  emergencyRelation: z.string().min(2),
  emergencyPhone: z.string().min(7),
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
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user || user.status !== 'ACTIVE') {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or inactive account');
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
    const user = await User.create({
      email: data.email.toLowerCase(),
      passwordHash,
      fullName: data.fullName,
      role: 'PATIENT',
      phone: data.phone,
    });

    const count = await Patient.countDocuments();
    const mrn = `MRN-${String(1001 + count).padStart(5, '0')}`;
    const patient = await Patient.create({
      userId: user._id,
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
    });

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
