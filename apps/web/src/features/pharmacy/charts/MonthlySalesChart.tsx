const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export type SalesMonth = (typeof MONTHS)[number];

export interface MonthlySalesDatum {
  month: SalesMonth;
  salesAmount: number;
}

interface MonthlySalesChartProps {
  data: MonthlySalesDatum[];
}

const CURRENCY_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const CHART_WIDTH = 920;
const CHART_HEIGHT = 390;
const PLOT_LEFT = 112;
const PLOT_RIGHT = 24;
const PLOT_TOP = 24;
const PLOT_BOTTOM = 105;
const PLOT_WIDTH = CHART_WIDTH - PLOT_LEFT - PLOT_RIGHT;
const PLOT_HEIGHT = CHART_HEIGHT - PLOT_TOP - PLOT_BOTTOM;

export function MonthlySalesChart({ data }: MonthlySalesChartProps) {
  const salesByMonth = new Map(data.map(({ month, salesAmount }) => [month, salesAmount]));
  const values = MONTHS.map((month) => salesByMonth.get(month));
  const hasSales = data.length > 0;
  const largestSale = Math.max(0, ...data.map(({ salesAmount }) => salesAmount));
  const scaleStep = largestSale > 0 ? 10 ** Math.floor(Math.log10(largestSale)) : 1;
  const axisMaximum = largestSale > 0
    ? Math.ceil(largestSale / scaleStep) * scaleStep
    : 4;
  const y = (value: number) => PLOT_TOP + PLOT_HEIGHT * (1 - value / axisMaximum);
  const x = (index: number) => PLOT_LEFT + (PLOT_WIDTH * index) / (MONTHS.length - 1);
  const yTicks = Array.from({ length: 5 }, (_, index) => (axisMaximum * index) / 4);

  let linePath = '';
  let areaPath = '';
  let currentSegment: Array<{ index: number; value: number }> = [];

  const closeSegment = () => {
    if (currentSegment.length === 0) return;
    const first = currentSegment[0];
    const last = currentSegment[currentSegment.length - 1];
    const segmentLine = currentSegment
      .map(({ index, value }, pointIndex) => `${pointIndex === 0 ? 'M' : 'L'} ${x(index)} ${y(value)}`)
      .join(' ');
    linePath += `${linePath ? ' ' : ''}${segmentLine}`;
    areaPath += `${areaPath ? ' ' : ''}${segmentLine} L ${x(last.index)} ${PLOT_TOP + PLOT_HEIGHT} L ${x(first.index)} ${PLOT_TOP + PLOT_HEIGHT} Z`;
    currentSegment = [];
  };

  values.forEach((value, index) => {
    if (value === undefined) {
      closeSegment();
      return;
    }
    currentSegment.push({ index, value });
  });
  closeSegment();

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:p-6" aria-labelledby="monthly-sales-title">
      <div className="mb-4">
        <h2 id="monthly-sales-title" className="text-sm font-semibold text-slate-900 sm:text-base">
          Monthly Sales Overview
        </h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">Pharmacy sales by month</p>
      </div>

      {!hasSales ? (
        <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 text-center">
          <p className="text-sm font-medium text-slate-600">No monthly sales data available</p>
          <p className="mt-1 text-xs text-slate-400">Sales figures will appear here when available.</p>
        </div>
      ) : (
        <div className="overflow-x-auto overscroll-x-contain">
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            role="img"
            aria-labelledby="monthly-sales-svg-title monthly-sales-svg-description"
            className="h-auto min-w-[760px] w-full"
          >
            <title id="monthly-sales-svg-title">Monthly pharmacy sales, January through December</title>
            <desc id="monthly-sales-svg-description">
              Sales amounts in Indian Rupees. Months without supplied sales data are left blank.
            </desc>
            <defs>
              <linearGradient id="monthly-sales-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#0D9488" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#0D9488" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {yTicks.map((tick, index) => {
              const tickY = y(tick);
              return (
                <g key={tick}>
                  <line
                    x1={PLOT_LEFT}
                    x2={CHART_WIDTH - PLOT_RIGHT}
                    y1={tickY}
                    y2={tickY}
                    stroke="#E2E8F0"
                    strokeDasharray={index === 0 ? undefined : '4 5'}
                  />
                  <text x={PLOT_LEFT - 12} y={tickY + 4} textAnchor="end" className="fill-slate-500" fontSize="11">
                    {CURRENCY_FORMATTER.format(tick)}
                  </text>
                </g>
              );
            })}

            <line
              x1={PLOT_LEFT}
              x2={PLOT_LEFT}
              y1={PLOT_TOP}
              y2={PLOT_TOP + PLOT_HEIGHT}
              stroke="#CBD5E1"
            />
            <line
              x1={PLOT_LEFT}
              x2={CHART_WIDTH - PLOT_RIGHT}
              y1={PLOT_TOP + PLOT_HEIGHT}
              y2={PLOT_TOP + PLOT_HEIGHT}
              stroke="#CBD5E1"
            />

            <text
              x="22"
              y={PLOT_TOP + PLOT_HEIGHT / 2}
              transform={`rotate(-90 22 ${PLOT_TOP + PLOT_HEIGHT / 2})`}
              textAnchor="middle"
              className="fill-slate-500"
              fontSize="11"
            >
              Sales (₹)
            </text>

            <path d={areaPath} fill="url(#monthly-sales-area)" className="transition-opacity duration-300" />
            <path
              d={linePath}
              fill="none"
              stroke="#0D9488"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-all duration-300"
            />

            {MONTHS.map((month, index) => {
              const value = values[index];
              const tickX = x(index);
              return (
                <g key={month}>
                  <line
                    x1={tickX}
                    x2={tickX}
                    y1={PLOT_TOP + PLOT_HEIGHT}
                    y2={PLOT_TOP + PLOT_HEIGHT + 5}
                    stroke="#94A3B8"
                  />
                  <text
                    x={tickX}
                    y={PLOT_TOP + PLOT_HEIGHT + 23}
                    transform={`rotate(-35 ${tickX} ${PLOT_TOP + PLOT_HEIGHT + 23})`}
                    textAnchor={index > 7 ? 'end' : 'start'}
                    className="fill-slate-500"
                    fontSize="11"
                  >
                    {month}
                  </text>
                  {value !== undefined && (
                    <circle
                      cx={tickX}
                      cy={y(value)}
                      r="4.5"
                      fill="#FFFFFF"
                      stroke="#0D9488"
                      strokeWidth="2.5"
                      tabIndex={0}
                      aria-label={`${month}: ${CURRENCY_FORMATTER.format(value)}`}
                      className="cursor-help transition-all duration-200 hover:r-[6px] focus:outline-none focus:stroke-blue-600"
                    >
                      <title>{`${month}: ${CURRENCY_FORMATTER.format(value)}`}</title>
                    </circle>
                  )}
                </g>
              );
            })}

            <text
              x={PLOT_LEFT + PLOT_WIDTH / 2}
              y={CHART_HEIGHT - 10}
              textAnchor="middle"
              className="fill-slate-500"
              fontSize="11"
            >
              Month
            </text>
          </svg>
        </div>
      )}
    </section>
  );
}
