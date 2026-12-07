import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface TrendPoint {
  key: string;
  label: string;
  present: number;
  excused: number;
  absent: number;
  total: number;
  percentage: number;
}

export interface DistributionData {
  total: number;
  present: number;
  excused: number;
  absent: number;
  presentPct: number;
  excusedPct: number;
  absentPct: number;
}

export interface ComparisonItem {
  label: string;
  code: string;
  present: number;
  total: number;
  percentage: number;
}

export interface HeatmapDay {
  date: string;
  present: number;
  total: number;
  percentage: number;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#161b28',
  border: '1px solid rgba(65, 71, 84, 0.5)',
  borderRadius: '8px',
  color: '#dee2f4',
  fontSize: '12px',
};

export function AttendanceTrendChart({
  data,
  granularity,
  onGranularityChange,
}: {
  data: TrendPoint[];
  granularity: 'daily' | 'weekly' | 'monthly';
  onGranularityChange: (g: 'daily' | 'weekly' | 'monthly') => void;
}) {
  return (
    <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg flex flex-col justify-between">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-space-lg">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface">Attendance Trend</h2>
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            Institutional check-in velocity across divisions
          </p>
        </div>
        <div
          className="inline-flex rounded-lg bg-surface-container p-1 border border-outline-variant/20"
          role="tablist"
        >
          {(['daily', 'weekly', 'monthly'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={granularity === mode}
              onClick={() => onGranularityChange(mode)}
              className={`px-3 py-1 rounded-md font-label-md text-label-md capitalize transition-all ${
                granularity === mode
                  ? 'bg-primary-container text-on-primary-container font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      <div className="w-full h-64">
        {data.length === 0 ? (
          <div className="h-full flex items-center justify-center text-sm text-on-surface-variant">
            No attendance sessions recorded for this filter range.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="mgmtTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#abc7ff" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#abc7ff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="4 4" stroke="rgba(139,145,159,0.2)" />
              <XAxis dataKey="label" tick={{ fill: '#8b919f', fontSize: 12 }} />
              <YAxis domain={[0, 100]} tick={{ fill: '#8b919f', fontSize: 12 }} width={38} />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(value) => [`${value}%`, 'Attendance']}
              />
              <Area
                type="monotone"
                dataKey="percentage"
                stroke="#abc7ff"
                strokeWidth={3}
                fill="url(#mgmtTrendFill)"
                activeDot={{ r: 5, fill: '#5de6ff', stroke: '#0e131f', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

export function AttendanceDistributionChart({ data }: { data: DistributionData }) {
  const chartData = [
    { name: 'Present', value: data.present, color: '#5de6ff' },
    { name: 'Excused', value: data.excused, color: '#c7bfff' },
    { name: 'Absent', value: data.absent, color: '#ffb4ab' },
  ].filter((d) => d.value > 0);

  const displayData =
    chartData.length > 0 ? chartData : [{ name: 'No Data', value: 1, color: '#303542' }];

  const attendedPct =
    data.total > 0 ? Math.round(((data.present + data.excused) / data.total) * 1000) / 10 : 0;

  return (
    <div className="rounded-xl bg-surface-container-low border border-outline-variant/20 p-space-lg flex flex-col justify-between">
      <div>
        <h2 className="font-headline-sm text-headline-sm text-on-surface">
          Attendance Distribution
        </h2>
        <p className="font-body-sm text-body-sm text-on-surface-variant">
          Verified status breakdown ({data.total} records)
        </p>
      </div>

      <div className="relative h-48 w-full my-2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Pie
              data={displayData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={56}
              outerRadius={76}
              paddingAngle={chartData.length > 1 ? 2 : 0}
              stroke="none"
            >
              {displayData.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono-metric text-mono-metric text-on-surface tabular-nums">
            {attendedPct}%
          </span>
          <span className="font-label-md text-label-md text-on-surface-variant">Attended</span>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#5de6ff]" />
            <span className="text-on-surface">Present</span>
          </div>
          <span className="font-mono-data text-on-surface tabular-nums">
            {data.present} ({data.presentPct}%)
          </span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#c7bfff]" />
            <span className="text-on-surface">Excused</span>
          </div>
          <span className="font-mono-data text-on-surface tabular-nums">
            {data.excused} ({data.excusedPct}%)
          </span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffb4ab]" />
            <span className="text-on-surface">Absent</span>
          </div>
          <span className="font-mono-data text-on-surface tabular-nums">
            {data.absent} ({data.absentPct}%)
          </span>
        </div>
      </div>
    </div>
  );
}

export function ComparisonBarChart({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle: string;
  items: ComparisonItem[];
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-headline-sm text-headline-sm text-on-surface">{title}</h3>
          <p className="font-body-sm text-body-sm text-on-surface-variant">{subtitle}</p>
        </div>
        <span className="font-mono-badge text-mono-badge px-2.5 py-1 rounded-full bg-primary/10 border border-primary/25 text-primary">
          {items.length} GROUPS
        </span>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-on-surface-variant">No comparison records available.</p>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={items} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(139,145,159,0.18)" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} tick={{ fill: '#8b919f', fontSize: 11 }} />
              <YAxis
                type="category"
                dataKey="code"
                width={68}
                tick={{ fill: '#dee2f4', fontSize: 11 }}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(value) => [`${value}%`, 'Attendance Rate']}
              />
              <Legend />
              <Bar dataKey="percentage" name="Attendance %" radius={[0, 6, 6, 0]} barSize={16}>
                {items.map((item) => (
                  <Cell
                    key={item.code}
                    fill={
                      item.percentage >= 88
                        ? '#5de6ff'
                        : item.percentage >= 75
                          ? '#abc7ff'
                          : '#ffb4ab'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function MonthlyHeatmapGrid({
  month,
  days,
}: {
  month: string;
  days: HeatmapDay[];
}) {
  const [y, m] = month.split('-').map(Number);
  const year = y ?? new Date().getFullYear();
  const monthIdx = (m ?? new Date().getMonth() + 1) - 1;
  const firstDay = new Date(year, monthIdx, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const dayLookup = new Map(days.map((d) => [d.date, d]));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-headline-sm text-headline-sm text-on-surface">
            Monthly Attendance Heatmap
          </h3>
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            {firstDay.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono-badge text-on-surface-variant">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded bg-secondary/80" /> ≥85%
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded bg-primary-container/70" /> ≥75%
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded bg-error/70" /> &lt;75%
          </span>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center font-label-md text-xs text-on-surface-variant">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5 font-mono-data text-xs tabular-nums">
        {Array.from({ length: startOffset }).map((_, i) => (
          <div key={`pad-${i}`} className="h-10 rounded-lg" />
        ))}
        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const dayNum = idx + 1;
          const dateKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
          const info = dayLookup.get(dateKey);

          const tone = !info
            ? 'bg-surface-container/60 text-on-surface-variant border-outline-variant/15'
            : info.percentage >= 85
              ? 'bg-secondary/20 text-secondary border-secondary/40'
              : info.percentage >= 75
                ? 'bg-primary-container/20 text-primary border-primary/40'
                : 'bg-error-container/30 text-error border-error/40';

          return (
            <div
              key={dateKey}
              title={
                info
                  ? `${dateKey}: ${info.percentage}% (${info.present}/${info.total})`
                  : `${dateKey}: No sessions`
              }
              className={`h-10 rounded-lg border flex flex-col items-center justify-center ${tone}`}
            >
              <span>{dayNum}</span>
              {info && <span className="text-[10px] leading-none">{info.percentage}%</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
