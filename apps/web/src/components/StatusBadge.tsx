const COLOR_MAP: Record<string, string> = {
  // General & appointments
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DISPENSED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SETTLED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NORMAL: 'bg-teal-50 text-teal-700 border-teal-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  // In progress / scheduled / partial
  SCHEDULED: 'bg-sky-50 text-sky-700 border-sky-200',
  CHECKED_IN: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  IN_CONSULTATION: 'bg-violet-50 text-violet-700 border-violet-200',
  ORDERED: 'bg-slate-100 text-slate-700 border-slate-200',
  COLLECTED: 'bg-sky-50 text-sky-700 border-sky-200',
  PROCESSING: 'bg-amber-50 text-amber-700 border-amber-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  PARTIAL: 'bg-amber-50 text-amber-700 border-amber-200',
  UNDER_REVIEW: 'bg-amber-50 text-amber-700 border-amber-200',
  RESERVED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  OPD: 'bg-sky-50 text-sky-700 border-sky-200',
  IPD: 'bg-rose-50 text-rose-700 border-rose-200',
  DISCHARGED: 'bg-slate-100 text-slate-600 border-slate-200',

  // Alerts / critical / occupied / unpaid
  OCCUPIED: 'bg-rose-50 text-rose-700 border-rose-200',
  UNPAID: 'bg-rose-50 text-rose-700 border-rose-200',
  OVERDUE: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold',
  REFUNDED: 'bg-slate-100 text-slate-600 border-slate-200',
  CRITICAL: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
  LOW: 'bg-amber-50 text-amber-700 border-amber-200',
  EMERGENCY: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold',
  STAT: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold',
  URGENT: 'bg-orange-50 text-orange-700 border-orange-200',
  CANCELLED: 'bg-slate-100 text-slate-500 border-slate-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  MAINTENANCE: 'bg-slate-200 text-slate-700 border-slate-300',
  INACTIVE: 'bg-slate-100 text-slate-500 border-slate-200',
};

export function StatusBadge({ value }: { value: string }) {
  const classes = COLOR_MAP[value] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs border ${classes}`}>
      {value.replace(/_/g, ' ')}
    </span>
  );
}
