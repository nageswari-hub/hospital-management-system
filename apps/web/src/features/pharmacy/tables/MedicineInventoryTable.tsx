export type InventoryStockStatus = 'In Stock' | 'Low Stock' | 'Out of Stock';

export interface MedicineInventoryRecord {
  medicineName: string;
  medicineId: string;
  genericName?: string | null;
  category?: string | null;
  manufacturer?: string | null;
  batchNumber?: string | null;
  availableQuantity: number;
  unitPrice: number;
  totalStockValue: number;
  stockStatus: InventoryStockStatus;
}

interface MedicineInventoryTableProps {
  inventory?: MedicineInventoryRecord[];
}

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const STATUS_STYLES: Record<InventoryStockStatus, { badge: string; indicator: string }> = {
  'In Stock': {
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    indicator: 'bg-emerald-500',
  },
  'Low Stock': {
    badge: 'border-amber-200 bg-amber-50 text-amber-700',
    indicator: 'bg-amber-500',
  },
  'Out of Stock': {
    badge: 'border-rose-200 bg-rose-50 text-rose-700',
    indicator: 'bg-rose-500',
  },
};

export function MedicineInventoryTable({ inventory = [] }: MedicineInventoryTableProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900 sm:text-base">Medicine Inventory</h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">Medicine stock, pricing and current status</p>
      </div>

      {inventory.length === 0 ? (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">No inventory records available</p>
          <p className="mt-1 text-xs text-slate-400">Medicine inventory will appear here when records are available.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1480px] text-left text-xs sm:text-sm">
            <caption className="sr-only">Pharmacy medicine inventory, pricing and stock status</caption>
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:text-[11px]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:px-5">Medicine Name</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Medicine ID</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Generic Name</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Category</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Manufacturer</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Batch Number</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Available Quantity</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Unit Price (INR)</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Total Stock Value (INR)</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:pr-5">Stock Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inventory.map((medicine) => {
                const statusStyle = STATUS_STYLES[medicine.stockStatus];
                const rowStyle = medicine.stockStatus === 'Out of Stock'
                  ? 'bg-rose-50/40 hover:bg-rose-50/70'
                  : medicine.stockStatus === 'Low Stock'
                    ? 'bg-amber-50/30 hover:bg-amber-50/60'
                    : 'hover:bg-slate-50/80';
                return (
                  <tr key={medicine.medicineId} className={`transition-colors ${rowStyle}`}>
                    <th scope="row" className="max-w-56 px-4 py-3.5 text-left font-semibold text-slate-900 sm:px-5">
                      <span className="block truncate" title={medicine.medicineName}>{medicine.medicineName}</span>
                    </th>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">{medicine.medicineId}</td>
                    <td className="max-w-48 truncate px-4 py-3.5 text-slate-600" title={medicine.genericName ?? undefined}>
                      {medicine.genericName || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">{medicine.category || '—'}</td>
                    <td className="max-w-48 truncate px-4 py-3.5 text-slate-600" title={medicine.manufacturer ?? undefined}>
                      {medicine.manufacturer || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">{medicine.batchNumber || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-slate-700">
                      {medicine.availableQuantity.toLocaleString('en-IN')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {INR_FORMATTER.format(medicine.unitPrice)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                      {INR_FORMATTER.format(medicine.totalStockValue)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 sm:pr-5">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyle.badge}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.indicator}`} aria-hidden="true" />
                        {medicine.stockStatus}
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
