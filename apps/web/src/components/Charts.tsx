export function BarChartCard({
  title,
  subtitle,
  items,
  valuePrefix = '',
  barColor = '#0D9488',
}: {
  title: string;
  subtitle?: string;
  items: Array<{ label: string; value: number }>;
  valuePrefix?: string;
  barColor?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-slate-400 py-8 text-center">No data available</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const pct = Math.max(4, Math.round((item.value / max) * 100));
            return (
              <div key={item.label}>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span className="truncate pr-2">{item.label}</span>
                  <span className="text-slate-900 font-semibold">
                    {valuePrefix}
                    {item.value.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, backgroundColor: barColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DonutChartCard({
  title,
  subtitle,
  segments,
}: {
  title: string;
  subtitle?: string;
  segments: Array<{ label: string; value: number; color: string }>;
}) {
  const total = segments.reduce((s, seg) => s + seg.value, 0);
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative w-32 h-32 shrink-0">
          <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
            <circle cx="60" cy="60" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="16" />
            {total > 0 &&
              segments.map((seg) => {
                const segLength = (seg.value / total) * circumference;
                const dashArray = `${segLength} ${circumference - segLength}`;
                const dashOffset = -offsetAcc;
                offsetAcc += segLength;
                return (
                  <circle
                    key={seg.label}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-bold text-slate-900">{total}</span>
            <span className="text-[10px] uppercase tracking-wider text-slate-500">Total</span>
          </div>
        </div>
        <div className="flex-1 w-full space-y-2">
          {segments.map((seg) => (
            <div key={seg.label} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                <span className="text-slate-600">{seg.label}</span>
              </div>
              <span className="font-semibold text-slate-900">
                {seg.value} ({total ? Math.round((seg.value / total) * 100) : 0}%)
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
