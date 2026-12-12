export type UserRole =
  | 'ADMIN'
  | 'DOCTOR'
  | 'NURSE'
  | 'RECEPTIONIST'
  | 'LAB_TECH'
  | 'PHARMACIST'
  | 'BILLING'
  | 'PATIENT';

export interface AuthUser {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  doctorId?: string;
  patientId?: string;
}

export interface DbStatus {
  mode: 'atlas' | 'local' | 'in-memory';
  readyState: string;
  host: string | null;
  database: string | null;
  atlasConfigured: boolean;
}

export interface DashboardOverview {
  dbStatus: DbStatus;
  kpis: {
    totalPatients: number;
    ipdPatients: number;
    totalDoctors: number;
    departmentsCount: number;
    totalAppointments: number;
    activeAppointments: number;
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    occupancyPct: number;
    pendingLabOrders: number;
    criticalLabResults: number;
    lowStockMedicines: number;
    expiringSoonMedicines: number;
    pendingPrescriptions: number;
    totalRevenueMinor: number;
    totalOutstandingMinor: number;
    pendingClaims: number;
  };
  charts: {
    wardOccupancy: Array<{ wardType: string; total: number; occupied: number; available: number; occupancyPct: number }>;
    departmentVisits: Array<{ department: string; count: number }>;
    revenueByDepartment: Array<{ department: string; amount: number }>;
    labByCategory: Array<{ category: string; count: number }>;
    appointmentStatuses: Array<{ status: string; count: number }>;
  };
  recentAudit: Array<{
    _id: string;
    actorName: string;
    actorRole: string;
    action: string;
    entityType: string;
    summary: string;
    createdAt: string;
  }>;
}

export interface PatientRecord {
  _id: string;
  mrn: string;
  fullName: string;
  dateOfBirth: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  bloodGroup: string;
  phone: string;
  email?: string;
  address: string;
  allergies: string[];
  careStatus: 'OPD' | 'IPD' | 'DISCHARGED';
  insurance?: { provider: string; policyNumber: string };
}

export interface DoctorRecord {
  _id: string;
  employeeNo: string;
  fullName: string;
  specialization: string;
  qualification: string;
  consultationFeeMinor: number;
  shiftLabel: string;
  available: boolean;
  departmentId?: { _id: string; name: string; code: string; floor: string };
}

export interface AppointmentRecord {
  _id: string;
  tokenNumber: string;
  patientId: PatientRecord;
  doctorId: DoctorRecord;
  departmentId: { _id: string; name: string; code?: string };
  scheduledAt: string;
  slotLabel: string;
  visitType: 'OPD' | 'FOLLOW_UP' | 'EMERGENCY' | 'TELEMEDICINE';
  priority: 'NORMAL' | 'URGENT' | 'EMERGENCY';
  status: 'SCHEDULED' | 'CHECKED_IN' | 'IN_CONSULTATION' | 'COMPLETED' | 'CANCELLED';
  reason: string;
}

export interface WardBedRecord {
  _id: string;
  bedCode: string;
  wardName: string;
  wardType: 'ICU' | 'GENERAL' | 'MATERNITY' | 'PEDIATRICS' | 'EMERGENCY' | 'PRIVATE';
  floor: string;
  dailyRateMinor: number;
  status: 'AVAILABLE' | 'OCCUPIED' | 'MAINTENANCE' | 'RESERVED';
  currentPatientId?: PatientRecord | null;
  admittedAt?: string | null;
  assignedNurseName?: string;
}

export interface VitalRecordItem {
  _id: string;
  patientId: { _id: string; mrn: string; fullName: string; careStatus: string } | string;
  recordedByName: string;
  bpSystolic: number;
  bpDiastolic: number;
  heartRate: number;
  spo2: number;
  temperatureC: number;
  respiratoryRate: number;
  notes?: string;
  createdAt: string;
}

export interface LabOrderRecord {
  _id: string;
  orderCode: string;
  patientId: { _id: string; mrn: string; fullName: string; bloodGroup?: string };
  doctorId: { _id: string; fullName: string; specialization?: string };
  testName: string;
  category: 'HEMATOLOGY' | 'BIOCHEMISTRY' | 'RADIOLOGY' | 'MICROBIOLOGY' | 'CARDIOLOGY';
  priority: 'ROUTINE' | 'STAT';
  sampleStatus: 'ORDERED' | 'COLLECTED' | 'PROCESSING' | 'COMPLETED';
  resultValue?: string;
  referenceRange?: string;
  unit?: string;
  flag: 'PENDING' | 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL';
  verifiedByName?: string;
  priceMinor: number;
  createdAt: string;
}

export interface MedicineRecord {
  _id: string;
  sku: string;
  name: string;
  genericName: string;
  category: string;
  batchNo: string;
  expiryDate: string;
  stockQty: number;
  reorderLevel: number;
  unitPriceMinor: number;
  manufacturer: string;
}

export interface PrescriptionRecord {
  _id: string;
  rxNumber: string;
  patientId: { _id: string; mrn: string; fullName: string; phone?: string };
  doctorId: { _id: string; fullName: string; specialization?: string };
  items: Array<{
    medicineId: string;
    medicineName: string;
    dosage: string;
    frequency: string;
    durationDays: number;
    quantity: number;
    instructions?: string;
  }>;
  status: 'PENDING' | 'DISPENSED' | 'CANCELLED';
  dispensedByName?: string;
  dispensedAt?: string;
  createdAt: string;
}

export interface InvoiceRecord {
  _id: string;
  invoiceNumber: string;
  sourceKey?: string;
  patientId: { _id: string; mrn: string; fullName: string; phone?: string };
  departmentName: string;
  items: Array<{
    category: string;
    description: string;
    qty: number;
    unitPriceMinor: number;
    totalMinor: number;
  }>;
  subtotalMinor: number;
  taxMinor: number;
  discountMinor: number;
  totalMinor: number;
  paidMinor: number;
  status: 'DRAFT' | 'UNPAID' | 'PARTIAL' | 'PAID' | 'REFUNDED' | 'CANCELLED';
  payments: Array<{
    method: string;
    amountMinor: number;
    referenceId: string;
    paidAt: string;
    recordedByName: string;
  }>;
  dueDate: string;
  notes?: string;
  cancelledReason?: string;
  cancelledByName?: string;
  cancelledAt?: string;
  updatedByName?: string;
  createdAt: string;
}

export interface InsuranceClaimRecord {
  _id: string;
  claimNumber: string;
  invoiceId: { _id: string; invoiceNumber: string; totalMinor: number; status: string };
  patientId: { _id: string; mrn: string; fullName: string };
  providerName: string;
  policyNumber: string;
  claimedMinor: number;
  approvedMinor: number;
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'SETTLED';
  remarks?: string;
}

export interface BillingOverviewData {
  kpis: {
    totalRevenueMinor: number;
    todayRevenueMinor: number;
    monthlyRevenueMinor: number;
    pendingPaymentsCount: number;
    pendingPaymentsMinor: number;
    paidInvoicesCount: number;
    outstandingAmountMinor: number;
    insuranceClaimsPending: number;
    insuranceClaimsApproved: number;
  };
  charts: {
    dailyRevenue: Array<{ label: string; amountMinor: number }>;
    weeklyRevenue: Array<{ label: string; amountMinor: number }>;
    monthlyRevenue: Array<{ label: string; amountMinor: number }>;
    revenueComparison: Array<{ label: string; amountMinor: number }>;
    paymentStatusOverview: Array<{
      label: 'Paid' | 'Partially Paid' | 'Pending' | 'Overdue' | 'Cancelled';
      count: number;
      amountMinor: number;
      color: string;
    }>;
  };
  transactions: {
    items: Array<{
      transactionId: string;
      patientName: string;
      invoiceNumber: string;
      paymentMethod: string;
      amountMinor: number;
      paymentDate: string;
      status: 'COMPLETED' | 'REFUNDED';
    }>;
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  recentInvoices: Array<{
    _id: string;
    invoiceNumber: string;
    patientName: string;
    departmentName: string;
    invoiceDate: string;
    dueDate: string;
    totalMinor: number;
    paidMinor: number;
    balanceMinor: number;
    status: string;
  }>;
}
