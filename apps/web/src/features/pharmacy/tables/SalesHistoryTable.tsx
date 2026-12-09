export type SalePaymentMethod = 'Cash' | 'Card' | 'UPI' | 'Other';
export type SalePaymentStatus = 'Paid' | 'Pending' | 'Refunded';

export interface SalesHistoryRecord {
  invoiceId: string;
  customerName?: string | null;
  medicineItems: string[];
  totalQuantity: number;
  subtotal: number;
  discount: number;
  finalAmount: number;
  paymentMethod: SalePaymentMethod;
  saleDate: string;
  paymentStatus: SalePaymentStatus;
}

interface SalesHistoryTableProps {
  sales: SalesHistoryRecord[];
}

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const PAYMENT_STATUS_STYLES: Record<SalePaymentStatus, string> = {
  Paid: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  Pending: 'border-amber-200 bg-amber-50 text-amber-700',
  Refunded: 'border-slate-200 bg-slate-100 text-slate-600',
};

const PAYMENT_METHOD_STYLES: Record<SalePaymentMethod, string> = {
  Cash: 'bg-emerald-50 text-emerald-700',
  Card: 'bg-blue-50 text-blue-700',
  UPI: 'bg-violet-50 text-violet-700',
  Other: 'bg-slate-100 text-slate-600',
};

function formatSaleDate(dateValue: string) {
  const date = new Date(dateValue);
  return Number.isNaN(date.getTime()) ? '—' : DATE_FORMATTER.format(date);
}

export function SalesHistoryTable({ sales }: SalesHistoryTableProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900 sm:text-base">Sales History</h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">Invoices, medicines and payment details</p>
      </div>

      {sales.length === 0 ? (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">No sales records available</p>
          <p className="mt-1 text-xs text-slate-400">Pharmacy sales will appear here when records are available.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1360px] text-left text-xs sm:text-sm">
            <caption className="sr-only">Pharmacy sales history with invoice, amount and payment details</caption>
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:text-[11px]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:px-5">Invoice ID</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Customer Name</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Medicine Items</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Total Quantity</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Subtotal (INR)</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Discount (INR)</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Final Amount (INR)</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Payment Method</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Sale Date</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:pr-5">Payment Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sales.map((sale) => {
                const medicineNames = sale.medicineItems.join(', ');
                return (
                  <tr key={sale.invoiceId} className="transition-colors hover:bg-slate-50/80">
                    <th scope="row" className="whitespace-nowrap px-4 py-3.5 text-left font-mono text-xs font-semibold text-slate-700 sm:px-5">
                      {sale.invoiceId}
                    </th>
                    <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-800">
                      {sale.customerName?.trim() || '—'}
                    </td>
                    <td className="max-w-60 truncate px-4 py-3.5 text-slate-600" title={medicineNames || undefined}>
                      {medicineNames || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {sale.totalQuantity.toLocaleString('en-IN')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {INR_FORMATTER.format(sale.subtotal)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-600">
                      {INR_FORMATTER.format(sale.discount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                      {INR_FORMATTER.format(sale.finalAmount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-medium ${PAYMENT_METHOD_STYLES[sale.paymentMethod]}`}>
                        {sale.paymentMethod}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                      <time dateTime={sale.saleDate}>{formatSaleDate(sale.saleDate)}</time>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 sm:pr-5">
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${PAYMENT_STATUS_STYLES[sale.paymentStatus]}`}>
                        {sale.paymentStatus}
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
