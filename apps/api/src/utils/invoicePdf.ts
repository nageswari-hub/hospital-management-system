export interface InvoicePdfInput {
  invoiceNumber: string;
  status: string;
  departmentName: string;
  invoiceDate: string;
  dueDate: string;
  patientName: string;
  patientMrn: string;
  patientPhone?: string;
  items: Array<{
    category: string;
    description: string;
    qty: number;
    unitPriceMinor: number;
    totalMinor: number;
  }>;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  paidMinor: number;
  notes?: string;
}

export interface PaymentReceiptPdfInput {
  receiptNumber: string;
  referenceId: string;
  invoiceNumber: string;
  patientName: string;
  patientMrn: string;
  method: string;
  amountMinor: number;
  paidAt: string;
  recordedByName: string;
  notes?: string;
}

export interface PrescriptionPdfInput {
  rxNumber: string;
  patientName: string;
  patientMrn: string;
  doctorName: string;
  status: string;
  issuedDate: string;
  items: Array<{
    medicineName: string;
    dosage: string;
    frequency: string;
    durationDays: number;
    quantity: number;
    instructions?: string;
  }>;
}

export interface LabReportPdfInput {
  orderCode: string;
  testName: string;
  category: string;
  patientName: string;
  patientMrn: string;
  doctorName: string;
  resultValue?: string;
  unit?: string;
  referenceRange?: string;
  flag: string;
  verifiedByName?: string;
  reportDate: string;
}

function escapePdfText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function formatInrPlain(minor: number): string {
  return `INR ${(minor / 100).toFixed(2)}`;
}

/**
 * Builds a self-contained, single-page PDF 1.4 document from text lines.
 */
function generatePdfBuffer(lines: string[]): Buffer {
  const textOps = lines
    .map((line, idx) => {
      const y = 760 - idx * 16;
      return `BT /F1 10 Tf 50 ${y} Td (${escapePdfText(line)}) Tj ET`;
    })
    .join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(textOps, 'utf8')} >>\nstream\n${textOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += object;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';

  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'utf8');
}

/**
 * Generates a PDF diagnostic laboratory report.
 */
export function generateLabReportPdfBuffer(rep: LabReportPdfInput): Buffer {
  const lines: string[] = [
    'MedCore Hospital Management System',
    'Official Diagnostic Laboratory Report',
    '------------------------------------------------------------',
    `Order Code     : ${rep.orderCode}`,
    `Test Name      : ${rep.testName} (${rep.category})`,
    `Report Date    : ${rep.reportDate.slice(0, 10)}`,
    '------------------------------------------------------------',
    `Patient Name   : ${rep.patientName}`,
    `MRN            : ${rep.patientMrn}`,
    `Ordering Doctor: Dr. ${rep.doctorName}`,
    '------------------------------------------------------------',
    `Result Value   : ${rep.resultValue ?? 'Pending'} ${rep.unit ?? ''}`,
    `Reference Range: ${rep.referenceRange ?? 'N/A'}`,
    `Flag           : ${rep.flag}`,
    `Verified By    : ${rep.verifiedByName ?? 'Laboratory Desk'}`,
    '------------------------------------------------------------',
  ];

  return generatePdfBuffer(lines);
}

/**
 * Generates a PDF invoice for a hospital patient.
 */
export function generateInvoicePdfBuffer(inv: InvoicePdfInput): Buffer {
  const lines: string[] = [
    'MedCore Hospital Management System',
    'Official Patient Tax Invoice',
    '------------------------------------------------------------',
    `Invoice Number : ${inv.invoiceNumber}`,
    `Status         : ${inv.status}`,
    `Department     : ${inv.departmentName}`,
    `Invoice Date   : ${inv.invoiceDate.slice(0, 10)}`,
    `Due Date       : ${inv.dueDate.slice(0, 10)}`,
    '------------------------------------------------------------',
    `Patient Name   : ${inv.patientName}`,
    `MRN            : ${inv.patientMrn}`,
  ];

  if (inv.patientPhone) {
    lines.push(`Phone          : ${inv.patientPhone}`);
  }

  lines.push(
    '------------------------------------------------------------',
    'Itemized Charges:'
  );

  for (const item of inv.items) {
    lines.push(
      `  - [${item.category}] ${item.description} | Qty: ${item.qty} x ${formatInrPlain(item.unitPriceMinor)} = ${formatInrPlain(item.totalMinor)}`
    );
  }

  lines.push(
    '------------------------------------------------------------',
    `Subtotal       : ${formatInrPlain(inv.subtotalMinor)}`,
    `Discount       : -${formatInrPlain(inv.discountMinor)}`,
    `Tax            : ${formatInrPlain(inv.taxMinor)}`,
    `Total Payable  : ${formatInrPlain(inv.totalMinor)}`,
    `Amount Paid    : ${formatInrPlain(inv.paidMinor)}`,
    `Balance Due    : ${formatInrPlain(Math.max(0, inv.totalMinor - inv.paidMinor))}`
  );

  if (inv.notes) {
    lines.push(
      '------------------------------------------------------------',
      `Notes: ${inv.notes}`
    );
  }

  return generatePdfBuffer(lines);
}

/**
 * Generates a PDF receipt for a recorded invoice payment.
 */
export function generateReceiptPdfBuffer(
  rcp: PaymentReceiptPdfInput
): Buffer {
  const lines: string[] = [
    'MedCore Hospital Management System',
    'Official Payment Receipt',
    '------------------------------------------------------------',
    `Receipt Number : ${rcp.receiptNumber}`,
    `Transaction ID : ${rcp.referenceId}`,
    `Invoice Number : ${rcp.invoiceNumber}`,
    `Payment Date   : ${rcp.paidAt.slice(0, 19).replace('T', ' ')}`,
    '------------------------------------------------------------',
    `Patient Name   : ${rcp.patientName}`,
    `MRN            : ${rcp.patientMrn}`,
    '------------------------------------------------------------',
    `Payment Method : ${rcp.method.replace(/_/g, ' ')}`,
    `Amount Paid    : ${formatInrPlain(rcp.amountMinor)}`,
    `Received By    : ${rcp.recordedByName}`,
  ];

  if (rcp.notes) {
    lines.push(`Notes          : ${rcp.notes}`);
  }

  lines.push(
    '------------------------------------------------------------',
    'Thank you for your payment.'
  );

  return generatePdfBuffer(lines);
}

/**
 * Generates a PDF prescription for a patient.
 */
export function generatePrescriptionPdfBuffer(
  rx: PrescriptionPdfInput
): Buffer {
  const lines: string[] = [
    'MedCore Hospital Management System',
    'Official Digital Prescription',
    '------------------------------------------------------------',
    `Rx Number      : ${rx.rxNumber}`,
    `Issued Date    : ${rx.issuedDate.slice(0, 10)}`,
    `Status         : ${rx.status}`,
    '------------------------------------------------------------',
    `Patient Name   : ${rx.patientName}`,
    `MRN            : ${rx.patientMrn}`,
    `Prescribed By  : Dr. ${rx.doctorName}`,
    '------------------------------------------------------------',
    'Medications:',
  ];

  for (const item of rx.items) {
    lines.push(
      `  - ${item.medicineName} | ${item.dosage} | ${item.frequency} | ${item.durationDays}d (Qty: ${item.quantity})`
    );

    if (item.instructions) {
      lines.push(`    Note: ${item.instructions}`);
    }
  }

  lines.push('------------------------------------------------------------');

  return generatePdfBuffer(lines);
}