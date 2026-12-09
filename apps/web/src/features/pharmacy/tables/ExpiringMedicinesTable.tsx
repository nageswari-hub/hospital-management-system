import { AlertTriangle, CalendarClock, CalendarDays } from 'lucide-react';

export interface ExpiringMedicineRecord {
  medicineName: string;
  medicineId: string;
  batchNumber: string;
  category: string;
  availableQuantity: number;
  expiryDate: string;
}

export type MedicineExpiryStatus = 'Expired' | 'Expiring Soon' | 'Upcoming' | 'Date Unavailable';

interface ExpiringMedicinesTableProps {
  medicines?: ExpiringMedicineRecord[];
  expiringSoonWithinDays?: number;
}

const STATUS_STYLES: Record<MedicineExpiryStatus, string> = {
  Expired: 'border-rose-200 bg-rose-50 text-rose-700',
  'Expiring Soon': 'border-amber-200 bg-amber-50 text-amber-800',
  Upcoming: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'Date Unavailable': 'border-slate-200 bg-slate-100 text-slate-600',
};

function parseLocalDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const date = new Date(Number(yearText), Number(monthText) - 1, Number(dayText));
  if (
    date.getFullYear() !== Number(yearText) ||
    date.getMonth() !== Number(monthText) - 1 ||
    date.getDate() !== Number(dayText)
  ) {
    return null;
  }
  return date;
}

function getDayDifference(from: Date, to: Date) {
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

function formatExpiryDate(date: Date | null) {
  if (!date) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function ExpiringMedicinesTable({
  medicines = [],
  expiringSoonWithinDays = 30,
}: ExpiringMedicinesTableProps) {
  const today = new Date();
  const normalizedToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900 sm:text-base">Expiring Medicines</h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">Medicines grouped by expiry urgency</p>
      </div>

      {medicines.length === 0 ? (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">No expiry records available</p>
          <p className="mt-1 text-xs text-slate-400">Medicines with expiry details will appear here.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-left text-xs sm:text-sm">
            <caption className="sr-only">Medicines and their expiry dates and status</caption>
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:text-[11px]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:px-5">Medicine Name</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Medicine ID</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Batch Number</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Category</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Available Quantity</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Expiry Date</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Days Until Expiry</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:pr-5">Expiry Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {medicines.map((medicine) => {
                const expiryDate = parseLocalDate(medicine.expiryDate);
                const dayDifference = expiryDate ? getDayDifference(normalizedToday, expiryDate) : null;
                const status: MedicineExpiryStatus = dayDifference === null
                  ? 'Date Unavailable'
                  : dayDifference < 0
                    ? 'Expired'
                    : dayDifference <= expiringSoonWithinDays
                      ? 'Expiring Soon'
                      : 'Upcoming';
                const StatusIcon = status === 'Expired'
                  ? AlertTriangle
                  : status === 'Expiring Soon'
                    ? CalendarClock
                    : CalendarDays;
                const rowStyle = status === 'Expired'
                  ? 'bg-rose-50/50 hover:bg-rose-50'
                  : status === 'Expiring Soon'
                    ? 'bg-amber-50/30 hover:bg-amber-50/60'
                    : 'hover:bg-slate-50';
                const daysLabel = dayDifference === null
                  ? '—'
                  : dayDifference < 0
                    ? `${Math.abs(dayDifference).toLocaleString('en-IN')} ${Math.abs(dayDifference) === 1 ? 'day' : 'days'} overdue`
                    : dayDifference === 0
                      ? 'Today'
                      : `${dayDifference.toLocaleString('en-IN')} ${dayDifference === 1 ? 'day' : 'days'}`;

                return (
                  <tr key={`${medicine.medicineId}-${medicine.batchNumber}`} className={`transition-colors ${rowStyle}`}>
                    <th scope="row" className="max-w-56 px-4 py-3.5 text-left font-semibold text-slate-900 sm:px-5">
                      <span className="block truncate" title={medicine.medicineName}>{medicine.medicineName}</span>
                    </th>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">{medicine.medicineId}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">{medicine.batchNumber}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">{medicine.category}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-slate-700">
                      {medicine.availableQuantity.toLocaleString('en-IN')}
                    </td>
                    <td className={`whitespace-nowrap px-4 py-3.5 font-medium ${status === 'Expired' ? 'text-rose-700' : 'text-slate-700'}`}>
                      <time dateTime={medicine.expiryDate}>{formatExpiryDate(expiryDate)}</time>
                    </td>
                    <td className={`whitespace-nowrap px-4 py-3.5 font-medium ${status === 'Expired' ? 'text-rose-700' : status === 'Expiring Soon' ? 'text-amber-700' : 'text-slate-600'}`}>
                      {daysLabel}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 sm:pr-5">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[status]}`}>
                        <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        {status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
