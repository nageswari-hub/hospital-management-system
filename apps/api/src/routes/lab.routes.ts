import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { LabOrder } from '../models/LabOrder.js';
import { recordAudit } from '../utils/audit.js';

export const labRouter = Router();

const createLabOrderSchema = z.object({
  patientId: z.string().min(10),
  doctorId: z.string().min(10),
  testName: z.string().min(2),
  category: z.enum(['HEMATOLOGY', 'BIOCHEMISTRY', 'RADIOLOGY', 'MICROBIOLOGY', 'CARDIOLOGY']),
  priority: z.enum(['ROUTINE', 'STAT']).default('ROUTINE'),
  priceMinor: z.number().int().min(0).default(75000),
});

const resultSchema = z.object({
  sampleStatus: z.enum(['ORDERED', 'COLLECTED', 'PROCESSING', 'COMPLETED']),
  resultValue: z.string().optional(),
  referenceRange: z.string().optional(),
  unit: z.string().optional(),
  flag: z.enum(['PENDING', 'NORMAL', 'HIGH', 'LOW', 'CRITICAL']).optional(),
});

labRouter.get(
  '/orders',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (req.user?.role === 'PATIENT' && req.user.patientId) {
      filter.patientId = req.user.patientId;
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
    const count = await LabOrder.countDocuments();
    const orderCode = `LAB-${String(3001 + count).padStart(5, '0')}`;
    const order = await LabOrder.create({
      ...req.body,
      orderCode,
      sampleStatus: 'ORDERED',
      flag: 'PENDING',
    });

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
  requireRoles('ADMIN', 'LAB_TECH', 'DOCTOR'),
  validateBody(resultSchema),
  asyncHandler(async (req, res) => {
    const order = await LabOrder.findById(req.params.id);
    if (!order) throw new ApiError(404, 'LAB_ORDER_NOT_FOUND', 'Lab order not found');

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
  asyncHandler(async (req, res) => {
    const order = await LabOrder.findById(req.params.id)
      .populate('patientId', 'mrn fullName')
      .populate('doctorId', 'fullName')
      .lean();
    if (!order) throw new ApiError(404, 'LAB_ORDER_NOT_FOUND', 'Lab order not found');

    const patient = order.patientId as unknown as { _id?: unknown; fullName?: string; mrn?: string } | null;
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
