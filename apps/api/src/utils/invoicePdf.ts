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

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function formatInrPlain(minor: number): string {
  return `INR ${(minor / 100).toFixed(2)}`;
}

/**
 * Generates a valid, self-contained PDF 1.4 document buffer for a hospital invoice.
 */
export function generateInvoicePdfBuffer(inv: InvoicePdfInput): Buffer {
  const lines: string[] = [];
  lines.push('MedCore Hospital Management System');
  lines.push('Official Patient Tax Invoice');
  lines.push('------------------------------------------------------------');
  lines.push(`Invoice Number : ${inv.invoiceNumber}`);
  lines.push(`Status         : ${inv.status}`);
  lines.push(`Department     : ${inv.departmentName}`);
  lines.push(`Invoice Date   : ${inv.invoiceDate.slice(0, 10)}`);
  lines.push(`Due Date       : ${inv.dueDate.slice(0, 10)}`);
  lines.push('------------------------------------------------------------');
  lines.push(`Patient Name   : ${inv.patientName}`);
  lines.push(`MRN            : ${inv.patientMrn}`);
  if (inv.patientPhone) lines.push(`Phone          : ${inv.patientPhone}`);
  lines.push('------------------------------------------------------------');
  lines.push('Itemized Charges:');
  for (const item of inv.items) {
    lines.push(
      `  - [${item.category}] ${item.description} | Qty: ${item.qty} x ${formatInrPlain(item.unitPriceMinor)} = ${formatInrPlain(item.totalMinor)}`
    );
  }
  lines.push('------------------------------------------------------------');
  lines.push(`Subtotal       : ${formatInrPlain(inv.subtotalMinor)}`);
  lines.push(`Discount       : -${formatInrPlain(inv.discountMinor)}`);
  lines.push(`Tax            : ${formatInrPlain(inv.taxMinor)}`);
  lines.push(`Total Payable  : ${formatInrPlain(inv.totalMinor)}`);
  lines.push(`Amount Paid    : ${formatInrPlain(inv.paidMinor)}`);
  lines.push(`Balance Due    : ${formatInrPlain(Math.max(0, inv.totalMinor - inv.paidMinor))}`);
  if (inv.notes) {
    lines.push('------------------------------------------------------------');
    lines.push(`Notes: ${inv.notes}`);
  }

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
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'utf8');
}
