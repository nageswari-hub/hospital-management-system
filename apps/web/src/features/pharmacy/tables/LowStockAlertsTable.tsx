import { AlertTriangle, ShoppingCart } from 'lucide-react';

export type LowStockAlertStatus = 'Critical' | 'Low Stock' | 'Reorder Required';

export interface LowStockMedicineAlert {
  medicineName: string;
  medicineId: string;
  category: string;
  availableStock: number;
  minimumStockLevel: number;
  supplier: string;
  status: LowStockAlertStatus;
}

interface LowStockAlertsTableProps {
  alerts?: LowStockMedicineAlert[];
}

const STATUS_STYLES: Record<LowStockAlertStatus, string> = {
  Critical: 'border-rose-200 bg-rose-50 text-rose-700',
  'Low Stock': 'border-amber-200 bg-amber-50 text-amber-700',
  'Reorder Required': 'border-orange-200 bg-orange-50 text-orange-700',
};

export function LowStockAlertsTable({ alerts = [] }: LowStockAlertsTableProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900 sm:text-base">Low Stock Alerts</h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">Medicines that need inventory attention</p>
      </div>

      {alerts.length === 0 ? (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">No low-stock alerts</p>
          <p className="mt-1 text-xs text-slate-400">Medicines below their minimum stock level will appear here.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-xs sm:text-sm">
            <caption className="sr-only">Pharmacy medicines with low stock levels</caption>
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:text-[11px]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:px-5">Medicine Name</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Medicine ID</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Category</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Available Stock</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Minimum Stock Level</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Supplier</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:pr-5">Stock Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {alerts.map((medicine) => {
                const isBelowMinimum = medicine.availableStock < medicine.minimumStockLevel;
                const StatusIcon = medicine.status === 'Reorder Required' ? ShoppingCart : AlertTriangle;
                return (
                  <tr
                    key={medicine.medicineId}
                    className={`transition-colors hover:bg-slate-50 ${isBelowMinimum ? 'bg-rose-50/40' : ''}`}
                  >
                    <th scope="row" className="max-w-56 px-4 py-3.5 text-left font-semibold text-slate-900 sm:px-5">
                      <span className="block truncate" title={medicine.medicineName}>{medicine.medicineName}</span>
                    </th>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">{medicine.medicineId}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">{medicine.category}</td>
                    <td className={`whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums ${isBelowMinimum ? 'text-rose-700' : 'text-slate-700'}`}>
                      {medicine.availableStock.toLocaleString('en-IN')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-600">
                      {medicine.minimumStockLevel.toLocaleString('en-IN')}
                    </td>
                    <td className="max-w-48 truncate px-4 py-3.5 text-slate-600" title={medicine.supplier}>{medicine.supplier}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 sm:pr-5">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[medicine.status]}`}>
                        <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        {medicine.status}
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
