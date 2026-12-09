export type PurchasePaymentStatus = 'Paid' | 'Unpaid' | 'Partially Paid';
export type PurchaseOrderStatus = 'Pending' | 'Approved' | 'Processing' | 'Delivered' | 'Cancelled';

export interface PurchaseOrderRecord {
  purchaseOrderId: string;
  supplierName: string;
  orderDate?: string | null;
  expectedDeliveryDate?: string | null;
  numberOfItems: number;
  totalAmount: number;
  paymentStatus: PurchasePaymentStatus;
  orderStatus: PurchaseOrderStatus;
}

interface PurchaseOrdersTableProps {
  purchaseOrders?: PurchaseOrderRecord[];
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

const PAYMENT_STATUS_STYLES: Record<PurchasePaymentStatus, string> = {
  Paid: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  Unpaid: 'border-rose-200 bg-rose-50 text-rose-700',
  'Partially Paid': 'border-amber-200 bg-amber-50 text-amber-700',
};

const ORDER_STATUS_STYLES: Record<PurchaseOrderStatus, string> = {
  Pending: 'border-amber-200 bg-amber-50 text-amber-700',
  Approved: 'border-blue-200 bg-blue-50 text-blue-700',
  Processing: 'border-violet-200 bg-violet-50 text-violet-700',
  Delivered: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  Cancelled: 'border-slate-200 bg-slate-100 text-slate-600',
};

function formatDate(dateValue?: string | null) {
  if (!dateValue) return '—';
  const date = new Date(dateValue);
  return Number.isNaN(date.getTime()) ? '—' : DATE_FORMATTER.format(date);
}

export function PurchaseOrdersTable({ purchaseOrders = [] }: PurchaseOrdersTableProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900 sm:text-base">Purchase Orders</h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">Supplier orders, delivery dates and payment status</p>
      </div>

      {purchaseOrders.length === 0 ? (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">No purchase orders available</p>
          <p className="mt-1 text-xs text-slate-400">Purchase order records will appear here when available.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-left text-xs sm:text-sm">
            <caption className="sr-only">Pharmacy purchase orders, delivery schedule and statuses</caption>
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:text-[11px]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:px-5">Purchase Order ID</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Supplier Name</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Order Date</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Expected Delivery Date</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Number of Items</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Total Amount (INR)</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Payment Status</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:pr-5">Order Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchaseOrders.map((order) => (
                <tr key={order.purchaseOrderId} className="transition-colors hover:bg-slate-50/80">
                  <th scope="row" className="whitespace-nowrap px-4 py-3.5 text-left font-mono text-xs font-semibold text-slate-700 sm:px-5">
                    {order.purchaseOrderId}
                  </th>
                  <td className="max-w-56 truncate px-4 py-3.5 font-medium text-slate-900" title={order.supplierName}>
                    {order.supplierName}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                    {order.orderDate ? <time dateTime={order.orderDate}>{formatDate(order.orderDate)}</time> : '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                    {order.expectedDeliveryDate ? (
                      <time dateTime={order.expectedDeliveryDate}>{formatDate(order.expectedDeliveryDate)}</time>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                    {order.numberOfItems.toLocaleString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                    {INR_FORMATTER.format(order.totalAmount)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${PAYMENT_STATUS_STYLES[order.paymentStatus]}`}>
                      {order.paymentStatus}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 sm:pr-5">
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${ORDER_STATUS_STYLES[order.orderStatus]}`}>
                      {order.orderStatus}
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
