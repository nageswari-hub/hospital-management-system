export type MedicineSalesStatus = 'High Demand' | 'Moderate Demand' | 'Low Demand';

export interface TopSellingMedicineRecord {
  medicineName: string;
  medicineId: string;
  category: string;
  unitsSold: number;
  totalRevenue: number;
  salesStatus: MedicineSalesStatus;
}

interface TopSellingMedicinesTableProps {
  medicines: TopSellingMedicineRecord[];
}

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const DEMAND_STYLES: Record<MedicineSalesStatus, string> = {
  'High Demand': 'border-teal-200 bg-teal-50 text-teal-700',
  'Moderate Demand': 'border-blue-200 bg-blue-50 text-blue-700',
  'Low Demand': 'border-slate-200 bg-slate-100 text-slate-600',
};

const RANK_STYLES = [
  'bg-amber-100 text-amber-800 ring-amber-200',
  'bg-slate-100 text-slate-700 ring-slate-200',
  'bg-orange-50 text-orange-800 ring-orange-200',
];

export function TopSellingMedicinesTable({ medicines }: TopSellingMedicinesTableProps) {
  const rankedMedicines = [...medicines].sort((a, b) => b.unitsSold - a.unitsSold);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900 sm:text-base">Top Selling Medicines</h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">Ranked by units sold</p>
      </div>

      {rankedMedicines.length === 0 ? (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">No medicine sales records available</p>
          <p className="mt-1 text-xs text-slate-400">Top-selling medicines will appear here when sales data is available.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs sm:text-sm">
            <caption className="sr-only">Top-selling pharmacy medicines</caption>
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:text-[11px]">
              <tr>
                <th scope="col" className="w-20 px-4 py-3 sm:px-5">Rank</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Medicine Name</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Medicine ID</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Category</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Units Sold</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Total Revenue (INR)</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:pr-5">Sales Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rankedMedicines.map((medicine, index) => {
                const rank = index + 1;
                const rankStyle = RANK_STYLES[index] ?? 'bg-slate-50 text-slate-500 ring-slate-200';
                return (
                  <tr key={medicine.medicineId} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-4 py-3.5 sm:px-5">
                      <span
                        aria-label={`Rank ${rank}${rank <= 3 ? ', top three' : ''}`}
                        className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-xs font-semibold ring-1 ring-inset ${rankStyle}`}
                      >
                        {rank}
                      </span>
                    </td>
                    <th scope="row" className="max-w-56 px-4 py-3.5 text-left font-semibold text-slate-900">
                      <span className="block truncate" title={medicine.medicineName}>{medicine.medicineName}</span>
                    </th>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">{medicine.medicineId}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">{medicine.category}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-slate-700">
                      {medicine.unitsSold.toLocaleString('en-IN')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                      {INR_FORMATTER.format(medicine.totalRevenue)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 sm:pr-5">
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${DEMAND_STYLES[medicine.salesStatus]}`}>
                        {medicine.salesStatus}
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
