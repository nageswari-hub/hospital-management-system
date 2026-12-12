import { Router } from 'express';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { getDbStatus } from '../config/database.js';
import { Patient } from '../models/Patient.js';
import { Doctor } from '../models/Doctor.js';
import { Department } from '../models/Department.js';
import { Appointment } from '../models/Appointment.js';
import { WardBed } from '../models/WardBed.js';
import { LabOrder } from '../models/LabOrder.js';
import { Medicine } from '../models/Medicine.js';
import { Prescription } from '../models/Prescription.js';
import { Invoice } from '../models/Invoice.js';
import { InsuranceClaim } from '../models/InsuranceClaim.js';
import { AuditLog } from '../models/AuditLog.js';

export const dashboardRouter = Router();

dashboardRouter.get(
  '/overview',
  authenticate,
  requireRoles('ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECH', 'PHARMACIST', 'BILLING', 'PATIENT'),
  asyncHandler(async (req, res) => {
    if (req.user?.role === 'PATIENT') {
      res.json({
        data: {
          dbStatus: getDbStatus(),
          kpis: {},
          charts: {
            wardOccupancy: [],
            departmentVisits: [],
            revenueByDepartment: [],
            labByCategory: [],
            appointmentStatuses: [],
          },
          recentAudit: [],
        },
      });
      return;
    }
    const auditLimit = Math.min(30, Math.max(1, Number(req.query.auditLimit ?? 8) || 8));
    const [
      totalPatients,
      ipdPatients,
      totalDoctors,
      availableDoctors,
      departmentsCount,
      appointments,
      beds,
      labOrders,
      medicines,
      pendingRx,
      invoices,
      claims,
      recentAudit,
    ] = await Promise.all([
      Patient.countDocuments(),
      Patient.countDocuments({ careStatus: 'IPD' }),
      Doctor.countDocuments(),
      Doctor.countDocuments({ available: true }),
      Department.countDocuments({ active: true }),
      Appointment.find().populate('departmentId', 'name').lean(),
      WardBed.find().lean(),
      LabOrder.find().lean(),
      Medicine.find().lean(),
      Prescription.countDocuments({ status: 'PENDING' }),
      Invoice.find().lean(),
      InsuranceClaim.find().lean(),
      AuditLog.find().sort({ createdAt: -1 }).limit(auditLimit).lean(),
    ]);

    const occupiedBeds = beds.filter((b) => b.status === 'OCCUPIED').length;
    const availableBeds = beds.filter((b) => b.status === 'AVAILABLE').length;
    const occupancyPct = beds.length > 0 ? Math.round((occupiedBeds / beds.length) * 100) : 0;

    const totalRevenueMinor = invoices.reduce((acc, inv) => acc + inv.paidMinor, 0);
    const totalOutstandingMinor = invoices.reduce(
      (acc, inv) => acc + Math.max(0, inv.totalMinor - inv.paidMinor),
      0
    );

    const lowStockMedicines = medicines.filter((m) => m.stockQty <= m.reorderLevel).length;
    const now = new Date();
    const sixtyDaysFromNow = new Date(now.getTime() + 60 * 86400_000);
    const expiringSoonMedicines = medicines.filter((m) => new Date(m.expiryDate) <= sixtyDaysFromNow).length;

    const pendingLabOrders = labOrders.filter((l) => l.sampleStatus !== 'COMPLETED').length;
    const criticalLabResults = labOrders.filter((l) => l.flag === 'CRITICAL').length;

    // Ward breakdown
    const wardMap = new Map<string, { total: number; occupied: number; available: number }>();
    for (const bed of beds) {
      const current = wardMap.get(bed.wardType) ?? { total: 0, occupied: 0, available: 0 };
      current.total += 1;
      if (bed.status === 'OCCUPIED') current.occupied += 1;
      if (bed.status === 'AVAILABLE') current.available += 1;
      wardMap.set(bed.wardType, current);
    }
    const wardOccupancy = Array.from(wardMap.entries()).map(([wardType, stats]) => ({
      wardType,
      ...stats,
      occupancyPct: stats.total ? Math.round((stats.occupied / stats.total) * 100) : 0,
    }));

    // Department visits
    const deptVisitsMap = new Map<string, number>();
    for (const appt of appointments) {
      const dept = appt.departmentId as unknown as { name?: string } | null;
      const name = dept?.name ?? 'General';
      deptVisitsMap.set(name, (deptVisitsMap.get(name) ?? 0) + 1);
    }
    const departmentVisits = Array.from(deptVisitsMap.entries()).map(([department, count]) => ({
      department,
      count,
    }));

    // Revenue by department
    const deptRevMap = new Map<string, number>();
    for (const inv of invoices) {
      deptRevMap.set(
        inv.departmentName,
        (deptRevMap.get(inv.departmentName) ?? 0) + Math.round(inv.totalMinor / 100)
      );
    }
    const revenueByDepartment = Array.from(deptRevMap.entries()).map(([department, amount]) => ({
      department,
      amount,
    }));

    // Lab category counts
    const labCatMap = new Map<string, number>();
    for (const order of labOrders) {
      labCatMap.set(order.category, (labCatMap.get(order.category) ?? 0) + 1);
    }
    const labByCategory = Array.from(labCatMap.entries()).map(([category, count]) => ({
      category,
      count,
    }));

    // Appointment status counts
    const apptStatusMap = new Map<string, number>();
    for (const a of appointments) {
      apptStatusMap.set(a.status, (apptStatusMap.get(a.status) ?? 0) + 1);
    }

    res.json({
      data: {
        dbStatus: getDbStatus(),
        kpis: {
          totalPatients,
          ipdPatients,
          totalDoctors,
          availableDoctors,
          departmentsCount,
          totalAppointments: appointments.length,
          activeAppointments: appointments.filter(
            (a) => a.status === 'SCHEDULED' || a.status === 'CHECKED_IN' || a.status === 'IN_CONSULTATION'
          ).length,
          totalBeds: beds.length,
          occupiedBeds,
          availableBeds,
          occupancyPct,
          pendingLabOrders,
          criticalLabResults,
          lowStockMedicines,
          expiringSoonMedicines,
          pendingPrescriptions: pendingRx,
          totalRevenueMinor: req.user?.role === 'ADMIN' || req.user?.role === 'BILLING'
            ? totalRevenueMinor
            : 0,
          totalOutstandingMinor: req.user?.role === 'ADMIN' || req.user?.role === 'BILLING'
            ? totalOutstandingMinor
            : 0,
          pendingClaims: claims.filter((c) => c.status === 'SUBMITTED' || c.status === 'UNDER_REVIEW').length,
        },
        charts: {
          wardOccupancy,
          departmentVisits,
          revenueByDepartment: req.user?.role === 'ADMIN' || req.user?.role === 'BILLING'
            ? revenueByDepartment
            : [],
          labByCategory,
          appointmentStatuses: Array.from(apptStatusMap.entries()).map(([status, count]) => ({
            status,
            count,
          })),
        },
        recentAudit: req.user?.role === 'ADMIN' ? recentAudit : [],
      },
    });
  })
);
