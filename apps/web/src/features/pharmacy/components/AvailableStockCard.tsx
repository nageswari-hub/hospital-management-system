import { PackageCheck } from 'lucide-react';

interface AvailableStockCardProps {
  availableStock?: number;
}

export function AvailableStockCard({ availableStock = 0 }: AvailableStockCardProps) {
  return (
    <article className="group rounded-2xl border border-slate-200 border-l-4 border-l-emerald-500 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">Available Stock</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {availableStock.toLocaleString()}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 sm:text-sm">
            Units currently available
          </p>
        </div>

        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 transition-colors duration-200 group-hover:bg-emerald-100 sm:h-12 sm:w-12">
          <PackageCheck className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}
