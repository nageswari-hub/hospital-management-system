import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Department } from '../models/Department.js';
import { Doctor } from '../models/Doctor.js';
import { Patient } from '../models/Patient.js';
import { Appointment } from '../models/Appointment.js';
import { Consultation } from '../models/Consultation.js';
import { WardBed } from '../models/WardBed.js';
import { VitalRecord } from '../models/VitalRecord.js';
import { LabOrder } from '../models/LabOrder.js';
import { Medicine } from '../models/Medicine.js';
import { Prescription } from '../models/Prescription.js';
import { Invoice } from '../models/Invoice.js';
import { InsuranceClaim } from '../models/InsuranceClaim.js';
import { AuditLog } from '../models/AuditLog.js';

export async function seedIfEmpty(): Promise<boolean> {
  if (!env.enableDemoSeed) return false;
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) return false;
  await seedAllData();
  return true;
}

export async function seedAllData(): Promise<void> {
  if (!env.enableDemoSeed) {
    throw new Error('Demo data seeding is disabled.');
  }

  await Promise.all([
    User.deleteMany({}),
    Department.deleteMany({}),
    Doctor.deleteMany({}),
    Patient.deleteMany({}),
    Appointment.deleteMany({}),
    Consultation.deleteMany({}),
    WardBed.deleteMany({}),
    VitalRecord.deleteMany({}),
    LabOrder.deleteMany({}),
    Medicine.deleteMany({}),
    Prescription.deleteMany({}),
    Invoice.deleteMany({}),
    InsuranceClaim.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash('Hospital@123', env.bcryptRounds);

  const departments = await Department.insertMany([
    { code: 'CARD', name: 'Cardiology', floor: '3rd Floor', headDoctorName: 'Dr. Aarav Sharma', phoneExtension: '301' },
    { code: 'NEUR', name: 'Neurology', floor: '4th Floor', headDoctorName: 'Dr. Meera Iyer', phoneExtension: '401' },
    { code: 'ORTH', name: 'Orthopedics', floor: '2nd Floor', headDoctorName: 'Dr. Vikram Patel', phoneExtension: '205' },
    { code: 'PEDI', name: 'Pediatrics', floor: '1st Floor', headDoctorName: 'Dr. Kavya Nair', phoneExtension: '108' },
    { code: 'EMER', name: 'Emergency & Trauma', floor: 'Ground Floor', headDoctorName: 'Dr. Rohan Verma', phoneExtension: '911' },
    { code: 'GENM', name: 'General Medicine', floor: '1st Floor', headDoctorName: 'Dr. Sneha Kulkarni', phoneExtension: '102' },
  ]);

  const deptByCode = new Map(departments.map((d) => [d.code, d]));

  const users = await User.insertMany([
    { email: 'admin@medcorehms.com', passwordHash, fullName: 'Dr. Rajeshwar Rao (Director)', role: 'ADMIN', phone: '+91-9876500001' },
    { email: 'doctor@medcorehms.com', passwordHash, fullName: 'Dr. Aarav Sharma', role: 'DOCTOR', phone: '+91-9876500002', departmentId: deptByCode.get('CARD')!._id },
    { email: 'doctor2@medcorehms.com', passwordHash, fullName: 'Dr. Meera Iyer', role: 'DOCTOR', phone: '+91-9876500003', departmentId: deptByCode.get('NEUR')!._id },
    { email: 'doctor3@medcorehms.com', passwordHash, fullName: 'Dr. Vikram Patel', role: 'DOCTOR', phone: '+91-9876500004', departmentId: deptByCode.get('ORTH')!._id },
    { email: 'nurse@medcorehms.com', passwordHash, fullName: 'Sister Ananya Menon', role: 'NURSE', phone: '+91-9876500005', departmentId: deptByCode.get('CARD')!._id },
    { email: 'reception@medcorehms.com', passwordHash, fullName: 'Priya Deshmukh', role: 'RECEPTIONIST', phone: '+91-9876500006' },
    { email: 'lab@medcorehms.com', passwordHash, fullName: 'Karthik Subramanian', role: 'LAB_TECH', phone: '+91-9876500007' },
    { email: 'pharmacy@medcorehms.com', passwordHash, fullName: 'Neha Joshi', role: 'PHARMACIST', phone: '+91-9876500008' },
    { email: 'billing@medcorehms.com', passwordHash, fullName: 'Suresh Nair', role: 'BILLING', phone: '+91-9876500009' },
    { email: 'patient@medcorehms.com', passwordHash, fullName: 'Arjun Reddy', role: 'PATIENT', phone: '+91-9876500010' },
  ].map((user) => ({ ...user, isDemo: true })));

  const userByEmail = new Map(users.map((u) => [u.email, u]));

  const doctors = await Doctor.insertMany([
    {
      userId: userByEmail.get('doctor@medcorehms.com')!._id,
      employeeNo: 'DOC-101',
      fullName: 'Dr. Aarav Sharma',
      departmentId: deptByCode.get('CARD')!._id,
      specialization: 'Interventional Cardiology',
      qualification: 'MD, DM (Cardiology)',
      consultationFeeMinor: 120000,
      shiftLabel: '09:00 AM - 05:00 PM',
    },
    {
      userId: userByEmail.get('doctor2@medcorehms.com')!._id,
      employeeNo: 'DOC-102',
      fullName: 'Dr. Meera Iyer',
      departmentId: deptByCode.get('NEUR')!._id,
      specialization: 'Clinical Neurology',
      qualification: 'MD, DM (Neurology)',
      consultationFeeMinor: 150000,
      shiftLabel: '10:00 AM - 06:00 PM',
    },
    {
      userId: userByEmail.get('doctor3@medcorehms.com')!._id,
      employeeNo: 'DOC-103',
      fullName: 'Dr. Vikram Patel',
      departmentId: deptByCode.get('ORTH')!._id,
      specialization: 'Joint Replacement & Trauma',
      qualification: 'MS (Orthopedics)',
      consultationFeeMinor: 100000,
      shiftLabel: '08:00 AM - 04:00 PM',
    },
  ]);

  const patients = await Patient.insertMany([
    {
      userId: userByEmail.get('patient@medcorehms.com')!._id,
      mrn: 'MRN-01001',
      fullName: 'Arjun Reddy',
      dateOfBirth: new Date('1988-05-14'),
      gender: 'MALE',
      bloodGroup: 'O+',
      phone: '+91-9876500010',
      email: 'patient@medcorehms.com',
      address: '42 Jubilee Hills, Hyderabad',
      allergies: ['Penicillin'],
      emergencyContact: { name: 'Lakshmi Reddy', relation: 'Spouse', phone: '+91-9876511122' },
      insurance: { provider: 'Star Health', policyNumber: 'SH-8841209' },
      careStatus: 'IPD',
      primaryDoctorId: doctors[0]._id,
    },
    {
      mrn: 'MRN-01002',
      fullName: 'Divya Krishnan',
      dateOfBirth: new Date('1994-11-22'),
      gender: 'FEMALE',
      bloodGroup: 'A+',
      phone: '+91-9845012345',
      email: 'divya.k@example.com',
      address: '18 Indiranagar, Bengaluru',
      allergies: [],
      emergencyContact: { name: 'Ramesh Krishnan', relation: 'Father', phone: '+91-9845099988' },
      insurance: { provider: 'HDFC ERGO', policyNumber: 'HE-442910' },
      careStatus: 'OPD',
      primaryDoctorId: doctors[1]._id,
    },
    {
      mrn: 'MRN-01003',
      fullName: 'Mohammed Farhan',
      dateOfBirth: new Date('1975-02-09'),
      gender: 'MALE',
      bloodGroup: 'B+',
      phone: '+91-9900112233',
      address: '78 Banjara Hills, Hyderabad',
      allergies: ['Sulfa drugs'],
      emergencyContact: { name: 'Ayesha Farhan', relation: 'Wife', phone: '+91-9900112244' },
      insurance: { provider: 'ICICI Lombard', policyNumber: 'IL-773190' },
      careStatus: 'IPD',
      primaryDoctorId: doctors[0]._id,
    },
    {
      mrn: 'MRN-01004',
      fullName: 'Sunita Choudhary',
      dateOfBirth: new Date('1966-08-30'),
      gender: 'FEMALE',
      bloodGroup: 'AB+',
      phone: '+91-9811223344',
      address: '12 Sector 14, Gurugram',
      allergies: ['Aspirin'],
      emergencyContact: { name: 'Amit Choudhary', relation: 'Son', phone: '+91-9811223355' },
      careStatus: 'IPD',
      primaryDoctorId: doctors[2]._id,
    },
    {
      mrn: 'MRN-01005',
      fullName: 'Rishi Malhotra',
      dateOfBirth: new Date('2001-03-19'),
      gender: 'MALE',
      bloodGroup: 'O-',
      phone: '+91-9822334455',
      address: '9 Koregaon Park, Pune',
      allergies: [],
      emergencyContact: { name: 'Seema Malhotra', relation: 'Mother', phone: '+91-9822334466' },
      careStatus: 'OPD',
      primaryDoctorId: doctors[2]._id,
    },
    {
      mrn: 'MRN-01006',
      fullName: 'Elena Dsouza',
      dateOfBirth: new Date('1982-12-03'),
      gender: 'FEMALE',
      bloodGroup: 'B-',
      phone: '+91-9833445566',
      address: '21 Bandra West, Mumbai',
      allergies: ['Latex'],
      emergencyContact: { name: 'Mark Dsouza', relation: 'Brother', phone: '+91-9833445577' },
      careStatus: 'DISCHARGED',
      primaryDoctorId: doctors[1]._id,
    },
  ]);

  const now = new Date();
  const appointments = await Appointment.insertMany([
    {
      tokenNumber: 'TKN-0101',
      patientId: patients[0]._id,
      doctorId: doctors[0]._id,
      departmentId: deptByCode.get('CARD')!._id,
      scheduledAt: new Date(now.getTime() - 2 * 3600_000),
      slotLabel: '10:00 AM',
      visitType: 'OPD',
      priority: 'URGENT',
      status: 'COMPLETED',
      reason: 'Chest tightness and elevated blood pressure follow-up',
      checkedInAt: new Date(now.getTime() - 2.2 * 3600_000),
    },
    {
      tokenNumber: 'TKN-0102',
      patientId: patients[1]._id,
      doctorId: doctors[1]._id,
      departmentId: deptByCode.get('NEUR')!._id,
      scheduledAt: new Date(now.getTime() + 1 * 3600_000),
      slotLabel: '11:30 AM',
      visitType: 'OPD',
      priority: 'NORMAL',
      status: 'CHECKED_IN',
      reason: 'Recurring migraine headaches for 3 weeks',
      checkedInAt: now,
    },
    {
      tokenNumber: 'TKN-0103',
      patientId: patients[2]._id,
      doctorId: doctors[0]._id,
      departmentId: deptByCode.get('CARD')!._id,
      scheduledAt: new Date(now.getTime() + 2 * 3600_000),
      slotLabel: '12:15 PM',
      visitType: 'EMERGENCY',
      priority: 'EMERGENCY',
      status: 'IN_CONSULTATION',
      reason: 'Acute arrhythmia & palpitations',
      checkedInAt: now,
    },
    {
      tokenNumber: 'TKN-0104',
      patientId: patients[4]._id,
      doctorId: doctors[2]._id,
      departmentId: deptByCode.get('ORTH')!._id,
      scheduledAt: new Date(now.getTime() + 3 * 3600_000),
      slotLabel: '02:00 PM',
      visitType: 'FOLLOW_UP',
      priority: 'NORMAL',
      status: 'SCHEDULED',
      reason: 'Post-ACL physiotherapy review',
    },
    {
      tokenNumber: 'TKN-0105',
      patientId: patients[3]._id,
      doctorId: doctors[2]._id,
      departmentId: deptByCode.get('ORTH')!._id,
      scheduledAt: new Date(now.getTime() + 4 * 3600_000),
      slotLabel: '03:30 PM',
      visitType: 'OPD',
      priority: 'URGENT',
      status: 'CHECKED_IN',
      reason: 'Right knee osteoarthritis flare-up',
      checkedInAt: now,
    },
  ]);

  const consultation = await Consultation.create({
    appointmentId: appointments[0]._id,
    patientId: patients[0]._id,
    doctorId: doctors[0]._id,
    chiefComplaint: 'Intermittent substernal chest discomfort on exertion',
    clinicalNotes: 'ECG shows mild sinus tachycardia; troponin ordered; continue beta-blocker.',
    diagnosisCode: 'I10',
    diagnosisName: 'Essential Hypertension with Angina Monitoring',
    followUpDate: new Date(now.getTime() + 7 * 86400_000),
  });

  await WardBed.insertMany([
    { bedCode: 'ICU-101', wardName: 'Cardiac ICU', wardType: 'ICU', floor: '3rd Floor', dailyRateMinor: 850000, status: 'OCCUPIED', currentPatientId: patients[0]._id, admittedAt: new Date(now.getTime() - 2 * 86400_000), assignedNurseName: 'Sister Ananya Menon' },
    { bedCode: 'ICU-102', wardName: 'Cardiac ICU', wardType: 'ICU', floor: '3rd Floor', dailyRateMinor: 850000, status: 'OCCUPIED', currentPatientId: patients[2]._id, admittedAt: new Date(now.getTime() - 1 * 86400_000), assignedNurseName: 'Sister Ananya Menon' },
    { bedCode: 'ICU-103', wardName: 'Neuro ICU', wardType: 'ICU', floor: '4th Floor', dailyRateMinor: 850000, status: 'AVAILABLE' },
    { bedCode: 'GEN-201', wardName: 'General Ward A', wardType: 'GENERAL', floor: '2nd Floor', dailyRateMinor: 250000, status: 'OCCUPIED', currentPatientId: patients[3]._id, admittedAt: new Date(now.getTime() - 3 * 86400_000), assignedNurseName: 'Sister Kavita' },
    { bedCode: 'GEN-202', wardName: 'General Ward A', wardType: 'GENERAL', floor: '2nd Floor', dailyRateMinor: 250000, status: 'AVAILABLE' },
    { bedCode: 'GEN-203', wardName: 'General Ward A', wardType: 'GENERAL', floor: '2nd Floor', dailyRateMinor: 250000, status: 'AVAILABLE' },
    { bedCode: 'GEN-204', wardName: 'General Ward B', wardType: 'GENERAL', floor: '2nd Floor', dailyRateMinor: 250000, status: 'MAINTENANCE' },
    { bedCode: 'PRV-301', wardName: 'Private Suite', wardType: 'PRIVATE', floor: '5th Floor', dailyRateMinor: 600000, status: 'AVAILABLE' },
    { bedCode: 'PRV-302', wardName: 'Private Suite', wardType: 'PRIVATE', floor: '5th Floor', dailyRateMinor: 600000, status: 'RESERVED' },
    { bedCode: 'MAT-101', wardName: 'Maternity Wing', wardType: 'MATERNITY', floor: '1st Floor', dailyRateMinor: 400000, status: 'AVAILABLE' },
    { bedCode: 'PED-101', wardName: 'Pediatric Care', wardType: 'PEDIATRICS', floor: '1st Floor', dailyRateMinor: 350000, status: 'AVAILABLE' },
    { bedCode: 'EMR-001', wardName: 'Emergency Bay 1', wardType: 'EMERGENCY', floor: 'Ground Floor', dailyRateMinor: 450000, status: 'AVAILABLE' },
  ]);

  await VitalRecord.insertMany([
    { patientId: patients[0]._id, recordedByName: 'Sister Ananya Menon', bpSystolic: 142, bpDiastolic: 90, heartRate: 88, spo2: 97, temperatureC: 36.9, respiratoryRate: 18, notes: 'Stable after morning beta-blocker dose' },
    { patientId: patients[2]._id, recordedByName: 'Sister Ananya Menon', bpSystolic: 154, bpDiastolic: 96, heartRate: 108, spo2: 94, temperatureC: 37.2, respiratoryRate: 22, notes: 'Continuous telemetry active' },
    { patientId: patients[3]._id, recordedByName: 'Sister Kavita', bpSystolic: 126, bpDiastolic: 82, heartRate: 76, spo2: 98, temperatureC: 36.7, respiratoryRate: 16, notes: 'Post-op pain well controlled' },
  ]);

  const medicines = await Medicine.insertMany([
    { sku: 'MED-001', name: 'Atorvastatin 20mg', genericName: 'Atorvastatin', category: 'Cardiovascular', batchNo: 'BT-2026A', expiryDate: new Date('2027-09-30'), stockQty: 240, reorderLevel: 50, unitPriceMinor: 1800, manufacturer: 'Cipla' },
    { sku: 'MED-002', name: 'Metoprolol Succinate 50mg', genericName: 'Metoprolol', category: 'Cardiovascular', batchNo: 'BT-2026B', expiryDate: new Date('2027-06-15'), stockQty: 180, reorderLevel: 40, unitPriceMinor: 2200, manufacturer: 'Sun Pharma' },
    { sku: 'MED-003', name: 'Paracetamol 650mg', genericName: 'Acetaminophen', category: 'Analgesic', batchNo: 'BT-2026C', expiryDate: new Date('2028-01-20'), stockQty: 520, reorderLevel: 100, unitPriceMinor: 450, manufacturer: 'GSK' },
    { sku: 'MED-004', name: 'Amoxicillin + Clavulanate 625mg', genericName: 'Co-Amoxiclav', category: 'Antibiotic', batchNo: 'BT-2025X', expiryDate: new Date(now.getTime() + 35 * 86400_000), stockQty: 18, reorderLevel: 30, unitPriceMinor: 3500, manufacturer: 'Alkem' },
    { sku: 'MED-005', name: 'Sumatriptan 50mg', genericName: 'Sumatriptan', category: 'Neurology', batchNo: 'BT-2026N', expiryDate: new Date('2027-11-10'), stockQty: 75, reorderLevel: 25, unitPriceMinor: 4800, manufacturer: 'Dr. Reddys' },
    { sku: 'MED-006', name: 'Enoxaparin 40mg Injection', genericName: 'Enoxaparin', category: 'Anticoagulant', batchNo: 'BT-2026E', expiryDate: new Date(now.getTime() + 45 * 86400_000), stockQty: 14, reorderLevel: 20, unitPriceMinor: 42000, manufacturer: 'Sanofi' },
  ]);

  await Prescription.insertMany([
    {
      rxNumber: 'RX-02001',
      patientId: patients[0]._id,
      doctorId: doctors[0]._id,
      consultationId: consultation._id,
      items: [
        { medicineId: medicines[0]._id, medicineName: medicines[0].name, dosage: '20mg', frequency: 'Once daily at night', durationDays: 30, quantity: 30, instructions: 'After dinner' },
        { medicineId: medicines[1]._id, medicineName: medicines[1].name, dosage: '50mg', frequency: 'Once daily morning', durationDays: 30, quantity: 30, instructions: 'Check pulse before dose' },
      ],
      status: 'PENDING',
    },
    {
      rxNumber: 'RX-02002',
      patientId: patients[1]._id,
      doctorId: doctors[1]._id,
      items: [
        { medicineId: medicines[4]._id, medicineName: medicines[4].name, dosage: '50mg', frequency: 'SOS for acute migraine', durationDays: 14, quantity: 10, instructions: 'Max 2 tablets in 24h' },
        { medicineId: medicines[2]._id, medicineName: medicines[2].name, dosage: '650mg', frequency: 'TID if headache persists', durationDays: 5, quantity: 15 },
      ],
      status: 'DISPENSED',
      dispensedByName: 'Neha Joshi',
      dispensedAt: new Date(now.getTime() - 3600_000),
    },
  ]);

  await LabOrder.insertMany([
    { orderCode: 'LAB-03001', patientId: patients[0]._id, doctorId: doctors[0]._id, testName: 'Troponin-I High Sensitivity', category: 'CARDIOLOGY', priority: 'STAT', sampleStatus: 'COMPLETED', resultValue: '0.02', referenceRange: '< 0.04', unit: 'ng/mL', flag: 'NORMAL', verifiedByName: 'Karthik Subramanian', completedAt: new Date(now.getTime() - 1800_000), priceMinor: 140000 },
    { orderCode: 'LAB-03002', patientId: patients[2]._id, doctorId: doctors[0]._id, testName: 'D-Dimer Quantitative', category: 'HEMATOLOGY', priority: 'STAT', sampleStatus: 'COMPLETED', resultValue: '1250', referenceRange: '< 500', unit: 'ng/mL FEU', flag: 'CRITICAL', verifiedByName: 'Karthik Subramanian', completedAt: new Date(now.getTime() - 900_000), priceMinor: 160000 },
    { orderCode: 'LAB-03003', patientId: patients[1]._id, doctorId: doctors[1]._id, testName: 'Brain MRI Without Contrast', category: 'RADIOLOGY', priority: 'ROUTINE', sampleStatus: 'PROCESSING', flag: 'PENDING', priceMinor: 550000 },
    { orderCode: 'LAB-03004', patientId: patients[3]._id, doctorId: doctors[2]._id, testName: 'Complete Blood Count (CBC)', category: 'HEMATOLOGY', priority: 'ROUTINE', sampleStatus: 'COLLECTED', flag: 'PENDING', priceMinor: 45000 },
    { orderCode: 'LAB-03005', patientId: patients[0]._id, doctorId: doctors[0]._id, testName: 'Lipid Profile Fasting', category: 'BIOCHEMISTRY', priority: 'ROUTINE', sampleStatus: 'ORDERED', flag: 'PENDING', priceMinor: 85000 },
  ]);

  const invoices = await Invoice.insertMany([
    {
      invoiceNumber: 'INV-05001',
      patientId: patients[0]._id,
      departmentName: 'Cardiology',
      items: [
        { category: 'CONSULTATION', description: 'Cardiology Specialist Consultation', qty: 1, unitPriceMinor: 120000, totalMinor: 120000 },
        { category: 'BED', description: 'Cardiac ICU (2 Days)', qty: 2, unitPriceMinor: 850000, totalMinor: 1700000 },
        { category: 'LAB', description: 'Troponin-I High Sensitivity', qty: 1, unitPriceMinor: 140000, totalMinor: 140000 },
      ],
      subtotalMinor: 1960000,
      taxMinor: 98000,
      discountMinor: 0,
      totalMinor: 2058000,
      paidMinor: 1000000,
      status: 'PARTIAL',
      payments: [
        { method: 'CARD', amountMinor: 1000000, referenceId: 'TXN-89012A', paidAt: new Date(now.getTime() - 86400_000), recordedByName: 'Suresh Nair' },
      ],
      dueDate: new Date(now.getTime() + 5 * 86400_000),
    },
    {
      invoiceNumber: 'INV-05002',
      patientId: patients[1]._id,
      departmentName: 'Neurology',
      items: [
        { category: 'CONSULTATION', description: 'Neurology Consultation', qty: 1, unitPriceMinor: 150000, totalMinor: 150000 },
        { category: 'LAB', description: 'Brain MRI Without Contrast', qty: 1, unitPriceMinor: 550000, totalMinor: 550000 },
      ],
      subtotalMinor: 700000,
      taxMinor: 35000,
      discountMinor: 0,
      totalMinor: 735000,
      paidMinor: 735000,
      status: 'PAID',
      payments: [
        { method: 'UPI', amountMinor: 735000, referenceId: 'UPI-55210K', paidAt: now, recordedByName: 'Suresh Nair' },
      ],
      dueDate: now,
    },
    {
      invoiceNumber: 'INV-05003',
      patientId: patients[2]._id,
      departmentName: 'Cardiology',
      items: [
        { category: 'BED', description: 'Cardiac ICU Admission Deposit', qty: 1, unitPriceMinor: 850000, totalMinor: 850000 },
        { category: 'LAB', description: 'D-Dimer Quantitative STAT', qty: 1, unitPriceMinor: 160000, totalMinor: 160000 },
      ],
      subtotalMinor: 1010000,
      taxMinor: 50500,
      discountMinor: 0,
      totalMinor: 1060500,
      paidMinor: 0,
      status: 'UNPAID',
      payments: [],
      dueDate: new Date(now.getTime() + 3 * 86400_000),
    },
  ]);

  await InsuranceClaim.insertMany([
    {
      claimNumber: 'CLM-9001',
      invoiceId: invoices[0]._id,
      patientId: patients[0]._id,
      providerName: 'Star Health',
      policyNumber: 'SH-8841209',
      claimedMinor: 1058000,
      approvedMinor: 0,
      status: 'UNDER_REVIEW',
      remarks: 'Cashless pre-authorization submitted with ICU admission summary',
    },
    {
      claimNumber: 'CLM-9002',
      invoiceId: invoices[2]._id,
      patientId: patients[2]._id,
      providerName: 'ICICI Lombard',
      policyNumber: 'IL-773190',
      claimedMinor: 1060500,
      approvedMinor: 900000,
      status: 'APPROVED',
      remarks: 'Approved subject to final discharge bill',
    },
  ]);

  await AuditLog.insertMany([
    { actorName: 'Dr. Rajeshwar Rao (Director)', actorRole: 'ADMIN', action: 'SYSTEM_SEED', entityType: 'Database', entityId: 'HMS-CLUSTER', summary: 'Initialized hospital master records and MongoDB Atlas collections' },
    { actorName: 'Dr. Aarav Sharma', actorRole: 'DOCTOR', action: 'COMPLETE_CONSULTATION', entityType: 'Consultation', entityId: String(consultation._id), summary: 'Completed consultation for TKN-0101 (I10 Essential Hypertension)' },
    { actorName: 'Karthik Subramanian', actorRole: 'LAB_TECH', action: 'CRITICAL_LAB_FLAG', entityType: 'LabOrder', entityId: 'LAB-03002', summary: 'Flagged critical D-Dimer result (1250 ng/mL FEU) for MRN-01003' },
  ]);

  console.log('[Seed] Hospital Management database populated successfully.');
}
