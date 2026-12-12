import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { LabOrder } from '../models/LabOrder.js';
import { recordAudit } from '../utils/audit.js';
import { createServiceInvoice } from '../utils/serviceInvoice.js';

export const labRouter = Router();

const createLabOrderSchema = z.object({
  patientId: z.string().min(10),
  doctorId: z.string().min(10),
  testName: z.string().trim().min(2).max(160),
  category: z.enum(['HEMATOLOGY', 'BIOCHEMISTRY', 'RADIOLOGY', 'MICROBIOLOGY', 'CARDIOLOGY']),
  priority: z.enum(['ROUTINE', 'STAT']).default('ROUTINE'),
  priceMinor: z.number().int().min(0).max(100_000_000).default(75000),
});

const resultSchema = z.object({
  sampleStatus: z.enum(['ORDERED', 'COLLECTED', 'PROCESSING', 'COMPLETED']),
  resultValue: z.string().trim().max(200).optional(),
  referenceRange: z.string().trim().max(100).optional(),
  unit: z.string().trim().max(40).optional(),
  flag: z.enum(['PENDING', 'NORMAL', 'HIGH', 'LOW', 'CRITICAL']).optional(),
});

labRouter.get(
  '/orders',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'LAB_TECH', 'PATIENT'),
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
    if (req.query.status) filter.sampleStatus = req.query.status;

    const orders = await LabOrder.find(filter)
      .populate('patientId', 'mrn fullName gender bloodGroup')
      .populate('doctorId', 'fullName specialization')
      .sort({ priority: -1, createdAt: -1 })
      .lean();

    res.json({ data: orders });
  })
);

labRouter.post(
  '/orders',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'LAB_TECH'),
  validateBody(createLabOrderSchema),
  asyncHandler(async (req, res) => {
    if (req.user?.role === 'DOCTOR' && (!req.user.doctorId || req.body.doctorId !== req.user.doctorId)) {
      throw new ApiError(403, 'FORBIDDEN', 'Doctors can only order tests under their own identity');
    }
    const count = await LabOrder.countDocuments();
    const orderCode = `LAB-${String(3001 + count).padStart(5, '0')}`;
    const order = await LabOrder.create({
      ...req.body,
      doctorId: req.user?.role === 'DOCTOR' ? req.user.doctorId : req.body.doctorId,
      orderCode,
      sampleStatus: 'ORDERED',
      flag: 'PENDING',
    });
    if (order.priceMinor && order.priceMinor > 0) {
      await createServiceInvoice({
        sourceKey: `lab:${order._id}`,
        patientId: order.patientId,
        departmentName: 'Laboratory',
        category: 'LAB',
        description: order.testName,
        quantity: 1,
        unitPriceMinor: order.priceMinor,
        recordedByName: req.user?.fullName ?? 'Lab Technician',
      });
    }

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Clinician',
      actorRole: req.user?.role ?? 'DOCTOR',
      action: 'CREATE_LAB_ORDER',
      entityType: 'LabOrder',
      entityId: String(order._id),
      summary: `Ordered ${order.testName} (${orderCode})`,
    });

    res.status(201).json({ data: order });
  })
);

labRouter.patch(
  '/orders/:id',
  authenticate,
  requireRoles('ADMIN', 'LAB_TECH'),
  validateBody(resultSchema),
  asyncHandler(async (req, res) => {
    const order = await LabOrder.findById(req.params.id);
    if (!order) throw new ApiError(404, 'LAB_ORDER_NOT_FOUND', 'Lab order not found');

    const allowedNextStage: Record<string, string> = {
      ORDERED: 'COLLECTED',
      COLLECTED: 'PROCESSING',
      PROCESSING: 'COMPLETED',
    };
    if (allowedNextStage[order.sampleStatus] !== req.body.sampleStatus) {
      throw new ApiError(409, 'INVALID_LAB_TRANSITION', `Cannot move a ${order.sampleStatus} order to ${req.body.sampleStatus}`);
    }
    if (req.body.sampleStatus === 'COMPLETED' && !req.body.resultValue?.trim()) {
      throw new ApiError(400, 'RESULT_REQUIRED', 'A result value is required before publishing the report');
    }

    order.sampleStatus = req.body.sampleStatus;
    if (req.body.resultValue !== undefined) order.resultValue = req.body.resultValue;
    if (req.body.referenceRange !== undefined) order.referenceRange = req.body.referenceRange;
    if (req.body.unit !== undefined) order.unit = req.body.unit;
    if (req.body.flag !== undefined) order.flag = req.body.flag;
    if (req.body.sampleStatus === 'COMPLETED') {
      order.completedAt = new Date();
      order.verifiedByName = req.user?.fullName ?? 'Lab Technician';
      if (order.flag === 'PENDING') order.flag = 'NORMAL';
    }
    await order.save();

    await recordAudit({
      actorId: req.user?.userId,
      actorName: req.user?.fullName ?? 'Lab Tech',
      actorRole: req.user?.role ?? 'LAB_TECH',
      action: 'UPDATE_LAB_RESULT',
      entityType: 'LabOrder',
      entityId: String(order._id),
      summary: `Updated ${order.orderCode} -> ${order.sampleStatus} (${order.flag})`,
    });

    res.json({ data: order });
  })
);

import { generateLabReportPdfBuffer } from '../utils/invoicePdf.js';

labRouter.get(
  '/orders/:id/pdf',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'LAB_TECH', 'PATIENT'),
  asyncHandler(async (req, res) => {
    const order = await LabOrder.findById(req.params.id)
      .populate('patientId', 'mrn fullName')
      .populate('doctorId', 'fullName')
      .lean();
    if (!order) throw new ApiError(404, 'LAB_ORDER_NOT_FOUND', 'Lab order not found');

    const patient = order.patientId as unknown as { _id?: unknown; fullName?: string; mrn?: string } | null;
    if (req.user?.role === 'PATIENT' && !req.user.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Patient identity is not linked');
    }
    if (req.user?.role === 'PATIENT' && String(patient?._id) !== req.user.patientId) {
      throw new ApiError(403, 'FORBIDDEN', 'Cannot download another patient lab report');
    }

    const doctor = order.doctorId as unknown as { fullName?: string } | null;
    const pdf = generateLabReportPdfBuffer({
      orderCode: order.orderCode ?? '',
      testName: order.testName,
      category: order.category,
      patientName: patient?.fullName ?? 'Unknown Patient',
      patientMrn: patient?.mrn ?? 'N/A',
      doctorName: doctor?.fullName ?? 'Attending Doctor',
      resultValue: order.resultValue,
      unit: order.unit,
      referenceRange: order.referenceRange,
      flag: order.flag ?? 'PENDING',
      verifiedByName: order.verifiedByName,
      reportDate: ((order as unknown as { createdAt?: Date }).createdAt ?? new Date()).toISOString(),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${order.orderCode}-report.pdf"`);
    res.send(pdf);
  })
);
