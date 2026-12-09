import { useId } from 'react';

export type StockCategory = 'Available Stock' | 'Low Stock' | 'Out of Stock';

export interface StockDistributionDatum {
  category: StockCategory;
  quantity: number;
}

interface StockDistributionChartProps {
  data: StockDistributionDatum[];
}

const STOCK_CATEGORIES: Array<{
  category: StockCategory;
  color: string;
  dotClass: string;
}> = [
  { category: 'Available Stock', color: '#16A34A', dotClass: 'bg-green-600' },
  { category: 'Low Stock', color: '#D97706', dotClass: 'bg-amber-600' },
  { category: 'Out of Stock', color: '#DC2626', dotClass: 'bg-red-600' },
];

const RADIUS = 70;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function StockDistributionChart({ data }: StockDistributionChartProps) {
  const chartId = useId();
  const quantityByCategory = new Map(data.map(({ category, quantity }) => [category, quantity]));
  const categories = STOCK_CATEGORIES.map(({ category, color, dotClass }) => ({
    category,
    color,
    dotClass,
    quantity: quantityByCategory.get(category) ?? 0,
  }));
  const total = categories.reduce((sum, item) => sum + item.quantity, 0);
  const isEmpty = data.length === 0 || total <= 0;
  let offset = 0;

  return (
    <section
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:p-6"
      aria-labelledby={`${chartId}-title`}
    >
      <div className="mb-4">
        <h2 id={`${chartId}-title`} className="text-sm font-semibold text-slate-900 sm:text-base">
          Stock Distribution
        </h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">Inventory quantities by stock status</p>
      </div>

      {isEmpty ? (
        <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 text-center">
          <p className="text-sm font-medium text-slate-600">Stock distribution is unavailable</p>
          <p className="mt-1 text-xs text-slate-400">Inventory quantities will appear here when available.</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center lg:gap-12">
          <svg
            viewBox="0 0 200 200"
            role="group"
            aria-label="Stock distribution donut chart"
            className="h-52 w-52 shrink-0 sm:h-56 sm:w-56"
          >
            <circle cx="100" cy="100" r={RADIUS} fill="none" stroke="#F1F5F9" strokeWidth="24" />
            <g transform="rotate(-90 100 100)">
              {categories.map(({ category, color, quantity }) => {
                const segmentLength = (quantity / total) * CIRCUMFERENCE;
                const segmentOffset = offset;
                offset += segmentLength;

                return (
                  <circle
                    key={category}
                    cx="100"
                    cy="100"
                    r={RADIUS}
                    fill="none"
                    stroke={color}
                    strokeWidth="24"
                    strokeDasharray={`${segmentLength} ${CIRCUMFERENCE - segmentLength}`}
                    strokeDashoffset={-segmentOffset}
                    tabIndex={0}
                    aria-label={`${category}: ${quantity.toLocaleString('en-IN')} units, ${Math.round((quantity / total) * 100)}%`}
                    className="cursor-help transition-[stroke-dasharray,stroke-dashoffset] duration-500 focus:outline-none focus:opacity-75"
                  >
                    <title>
                      {`${category}: ${quantity.toLocaleString('en-IN')} units (${Math.round((quantity / total) * 100)}%)`}
                    </title>
                  </circle>
                );
              })}
            </g>
            <text
              x="100"
              y="96"
              textAnchor="middle"
              className="fill-slate-900"
              fontSize="24"
              fontWeight="700"
              aria-hidden="true"
            >
              {total.toLocaleString('en-IN')}
            </text>
            <text
              x="100"
              y="118"
              textAnchor="middle"
              className="fill-slate-500"
              fontSize="10"
              aria-hidden="true"
            >
              Total units
            </text>
          </svg>

          <ul className="w-full max-w-xs space-y-4" aria-label="Stock category legend">
            {categories.map(({ category, dotClass, quantity }) => {
              const percentage = Math.round((quantity / total) * 100);
              return (
                <li key={category} className="flex items-center justify-between gap-4 rounded-lg px-2 py-1 transition-colors hover:bg-slate-50">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className={`h-3 w-3 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
                    <span className="truncate text-sm text-slate-600">{category}</span>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="block text-sm font-semibold text-slate-900">
                      {quantity.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-slate-500">{percentage}%</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
