export type SupplierStatus = 'Active' | 'Inactive' | 'On Hold';

export interface SupplierPerformanceRecord {
  supplierName: string;
  supplierId: string;
  contactNumber?: string | null;
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  totalPurchaseAmount: number;
  lastOrderDate?: string | null;
  status: SupplierStatus;
}

interface SupplierPerformanceTableProps {
  suppliers?: SupplierPerformanceRecord[];
}

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const STATUS_STYLES: Record<SupplierStatus, string> = {
  Active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  Inactive: 'border-slate-200 bg-slate-100 text-slate-600',
  'On Hold': 'border-amber-200 bg-amber-50 text-amber-700',
};

function formatOrderDate(dateValue?: string | null) {
  if (!dateValue) return '—';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function SupplierPerformanceTable({ suppliers = [] }: SupplierPerformanceTableProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900 sm:text-base">Supplier Performance</h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">Orders, purchasing activity and supplier status</p>
      </div>

      {suppliers.length === 0 ? (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">No supplier records available</p>
          <p className="mt-1 text-xs text-slate-400">Supplier performance will appear here when records are available.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] text-left text-xs sm:text-sm">
            <caption className="sr-only">Pharmacy supplier order and purchasing performance</caption>
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:text-[11px]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:px-5">Supplier Name</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Supplier ID</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Contact Number</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Total Orders</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Completed Orders</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Pending Orders</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Total Purchase Amount (INR)</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Last Order Date</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:pr-5">Supplier Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {suppliers.map((supplier) => (
                <tr key={supplier.supplierId} className="transition-colors hover:bg-slate-50/80">
                  <th scope="row" className="max-w-56 px-4 py-3.5 text-left font-semibold text-slate-900 sm:px-5">
                    <span className="block truncate" title={supplier.supplierName}>{supplier.supplierName}</span>
                  </th>
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">{supplier.supplierId}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">{supplier.contactNumber || '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                    {supplier.totalOrders.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                    {supplier.completedOrders.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                    {supplier.pendingOrders.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                    {INR_FORMATTER.format(supplier.totalPurchaseAmount)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                    {supplier.lastOrderDate ? (
                      <time dateTime={supplier.lastOrderDate}>{formatOrderDate(supplier.lastOrderDate)}</time>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 sm:pr-5">
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[supplier.status]}`}>
                      {supplier.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
