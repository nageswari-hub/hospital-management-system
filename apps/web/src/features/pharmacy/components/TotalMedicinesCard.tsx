import { Activity, Pill } from 'lucide-react';

interface TotalMedicinesCardProps {
  medicineCount?: number;
}

export function TotalMedicinesCard({ medicineCount = 0 }: TotalMedicinesCardProps) {
  return (
    <article className="group rounded-2xl border border-slate-200 border-l-4 border-l-blue-500 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">Total Medicines</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {medicineCount.toLocaleString()}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 sm:text-sm">
            Registered medicines in inventory
          </p>
        </div>

        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition-colors duration-200 group-hover:bg-blue-100 sm:h-12 sm:w-12">
          <Pill className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
        </span>
      </div>

      <div className="mt-5 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <Activity className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
        <span>Live inventory count</span>
      </div>
    </article>
  );
}
