import { useId } from 'react';

export interface ExpiryOverviewDatum {
  label: string;
  count: number;
}

interface ExpiryOverviewChartProps {
  data?: ExpiryOverviewDatum[];
}

const CHART_WIDTH = 760;
const LEFT_GUTTER = 168;
const RIGHT_GUTTER = 70;
const TOP_GUTTER = 26;
const ROW_HEIGHT = 58;
const BOTTOM_GUTTER = 50;

function getUrgencyColor(label: string) {
  const normalizedLabel = label.toLowerCase();
  if (normalizedLabel.includes('expired')) return '#DC2626';
  if (normalizedLabel.includes('30')) return '#EA580C';
  if (normalizedLabel.includes('60')) return '#D97706';
  if (normalizedLabel.includes('90')) return '#EAB308';
  return '#0D9488';
}

export function ExpiryOverviewChart({ data = [] }: ExpiryOverviewChartProps) {
  const chartId = useId();
  const isEmpty = data.length === 0;
  const chartHeight = TOP_GUTTER + data.length * ROW_HEIGHT + BOTTOM_GUTTER;
  const plotWidth = CHART_WIDTH - LEFT_GUTTER - RIGHT_GUTTER;
  const largestCount = Math.max(0, ...data.map(({ count }) => count));
  const axisMaximum = Math.max(4, Math.ceil(largestCount / 4) * 4);
  const axisTicks = Array.from({ length: 5 }, (_, index) => (axisMaximum * index) / 4);

  return (
    <section
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:p-6"
      aria-labelledby={`${chartId}-title`}
    >
      <div className="mb-4">
        <h2 id={`${chartId}-title`} className="text-sm font-semibold text-slate-900 sm:text-base">
          Expiry Overview
        </h2>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">Medicines by expiry urgency</p>
      </div>

      {isEmpty ? (
        <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 text-center">
          <p className="text-sm font-medium text-slate-600">Expiry data is unavailable</p>
          <p className="mt-1 text-xs text-slate-400">Expiry categories will appear here when data is available.</p>
        </div>
      ) : (
        <div className="overflow-x-auto overscroll-x-contain">
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${chartHeight}`}
            role="img"
            aria-labelledby={`${chartId}-svg-title ${chartId}-svg-description`}
            className="h-auto min-w-[560px] w-full"
          >
            <title id={`${chartId}-svg-title`}>Medicine expiry overview bar chart</title>
            <desc id={`${chartId}-svg-description`}>
              Medicine counts by expiry category. Exact counts are displayed beside each bar.
            </desc>

            {axisTicks.map((tick) => {
              const tickX = LEFT_GUTTER + (plotWidth * tick) / axisMaximum;
              return (
                <g key={tick}>
                  <line
                    x1={tickX}
                    x2={tickX}
                    y1={TOP_GUTTER - 8}
                    y2={chartHeight - BOTTOM_GUTTER + 2}
                    stroke="#E2E8F0"
                    strokeDasharray={tick === 0 ? undefined : '4 5'}
                  />
                  <text
                    x={tickX}
                    y={chartHeight - 18}
                    textAnchor="middle"
                    className="fill-slate-500"
                    fontSize="11"
                  >
                    {tick.toLocaleString('en-IN')}
                  </text>
                </g>
              );
            })}

            {data.map(({ label, count }, index) => {
              const rowCenter = TOP_GUTTER + index * ROW_HEIGHT + ROW_HEIGHT / 2;
              const safeCount = Math.max(0, count);
              const barWidth = (safeCount / axisMaximum) * plotWidth;
              const color = getUrgencyColor(label);
              const countX = Math.min(LEFT_GUTTER + barWidth + 10, CHART_WIDTH - RIGHT_GUTTER + 30);

              return (
                <g key={`${label}-${index}`}>
                  <text
                    x={LEFT_GUTTER - 14}
                    y={rowCenter + 4}
                    textAnchor="end"
                    className="fill-slate-600"
                    fontSize="12"
                  >
                    {label}
                  </text>
                  <rect
                    x={LEFT_GUTTER}
                    y={rowCenter - 11}
                    width={plotWidth}
                    height="22"
                    rx="7"
                    fill="#F1F5F9"
                  />
                  <rect
                    x={LEFT_GUTTER}
                    y={rowCenter - 11}
                    width={barWidth}
                    height="22"
                    rx="7"
                    fill={color}
                    tabIndex={0}
                    aria-label={`${label}: ${count.toLocaleString('en-IN')} medicines`}
                    className="transition-all duration-500 ease-out focus:outline-none focus:brightness-90"
                  >
                    <title>{`${label}: ${count.toLocaleString('en-IN')} medicines`}</title>
                  </rect>
                  <text
                    x={countX}
                    y={rowCenter + 4}
                    className="fill-slate-700"
                    fontSize="12"
                    fontWeight="600"
                  >
                    {count.toLocaleString('en-IN')}
                  </text>
                </g>
              );
            })}

            <text
              x={LEFT_GUTTER + plotWidth / 2}
              y={chartHeight - 2}
              textAnchor="middle"
              className="fill-slate-500"
              fontSize="11"
            >
              Medicine count
            </text>
          </svg>
        </div>
      )}
    </section>
  );
}
