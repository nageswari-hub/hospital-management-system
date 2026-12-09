import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';

export type PharmacyTransactionType = 'Sale' | 'Purchase';
export type PharmacyTransactionStatus = 'Completed' | 'Pending' | 'Cancelled';

export interface RecentTransaction {
  transactionId: string;
  medicineName: string;
  transactionType: PharmacyTransactionType;
  quantity: number;
  amount: number;
  date: string;
  status: PharmacyTransactionStatus;
}

interface RecentTransactionsTableProps {
  transactions: RecentTransaction[];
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

const STATUS_STYLES: Record<PharmacyTransactionStatus, string> = {
  Completed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  Pending: 'border-amber-200 bg-amber-50 text-amber-700',
  Cancelled: 'border-slate-200 bg-slate-100 text-slate-600',
};

function formatDate(dateValue: string) {
  const date = new Date(dateValue);
  return Number.isNaN(date.getTime()) ? dateValue : DATE_FORMATTER.format(date);
}

export function RecentTransactionsTable({ transactions }: RecentTransactionsTableProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900 sm:text-base">Recent Transactions</h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">Latest pharmacy sales and purchases</p>
      </div>

      {transactions.length === 0 ? (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-600">No transactions available</p>
          <p className="mt-1 text-xs text-slate-400">Recent pharmacy activity will appear here.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-xs sm:text-sm">
            <caption className="sr-only">Recent pharmacy sales and purchase transactions</caption>
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:text-[11px]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:px-5">Transaction ID</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Medicine Name</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Transaction Type</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Quantity</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Amount (INR)</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Date</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 sm:pr-5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((transaction) => {
                const isSale = transaction.transactionType === 'Sale';
                const TypeIcon = isSale ? ArrowUpRight : ArrowDownLeft;
                return (
                  <tr key={transaction.transactionId} className="transition-colors hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-slate-700 sm:px-5">
                      {transaction.transactionId}
                    </td>
                    <td className="max-w-56 truncate px-4 py-3.5 font-medium text-slate-900" title={transaction.medicineName}>
                      {transaction.medicineName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${isSale ? 'bg-blue-50 text-blue-700' : 'bg-teal-50 text-teal-700'}`}>
                        <TypeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        {transaction.transactionType}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-slate-700">
                      {transaction.quantity.toLocaleString('en-IN')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                      {INR_FORMATTER.format(transaction.amount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                      <time dateTime={transaction.date}>{formatDate(transaction.date)}</time>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 sm:pr-5">
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[transaction.status]}`}>
                        {transaction.status}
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
