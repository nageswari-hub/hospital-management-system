
function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function formatInrPlain(minor: number): string {
  return `INR ${(minor / 100).toFixed(2)}`;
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

export function generateReceiptPdfBuffer(rcp: PaymentReceiptPdfInput): Buffer {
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
  lines.push('------------------------------------------------------------');
  lines.push('Thank you for your payment.');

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
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'utf8');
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

  const textOps = lines
    .map((line, idx) => `BT /F1 10 Tf 50 ${760 - idx * 16} Td (${escapePdfText(line)}) Tj ET`)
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
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'utf8');
}
