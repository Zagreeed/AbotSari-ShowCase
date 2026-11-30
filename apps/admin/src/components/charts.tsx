import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { formatDay } from '@/lib/format';

/** A small line with a soft fill and no axes, drawn as inline SVG like the board. */
export function Spark({
  values,
  color,
  label,
}: {
  values: number[];
  color: string;
  label: string;
}) {
  const w = 200;
  const h = 44;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const y = (v: number) => h - 2 - ((v - min) / (max - min || 1)) * (h - 4);
  const line = values
    .map(
      (v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${y(v).toFixed(1)}`,
    )
    .join('');
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      role="img"
      aria-label={label}
      className="max-w-[200px]"
      preserveAspectRatio="none"
    >
      {values.length > 1 && (
        <path
          d={`${line}L${w},${h}L0,${h}Z`}
          style={{ fill: `color-mix(in srgb, ${color} 14%, transparent)` }}
        />
      )}
      <path
        d={
          values.length > 1
            ? line
            : `M0,${y(values[0] ?? 0)}L${w},${y(values[0] ?? 0)}`
        }
        fill="none"
        stroke={color}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function SparkBars({
  values,
  color,
  label,
}: {
  values: number[];
  color: string;
  label: string;
}) {
  const w = 200;
  const h = 44;
  const max = Math.max(...values, 1);
  const gap = w / Math.max(values.length, 1);
  const bw = Math.max(1, gap * 0.7);
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      role="img"
      aria-label={label}
      className="max-w-[200px]"
      preserveAspectRatio="none"
    >
      {values.map((v, i) => {
        const bh = Math.max(v ? 2 : 0, (v / max) * h);
        return (
          <rect
            key={i}
            x={i * gap + (gap - bw) / 2}
            y={h - bh}
            width={bw}
            height={bh}
            rx={1}
            style={{ fill: color }}
          />
        );
      })}
    </svg>
  );
}

/** Parcel space in use, as a ring with the percentage in the middle. */
export function Ring({ percent, color }: { percent: number; color: string }) {
  const c = 113.1;
  return (
    <svg
      viewBox="0 0 44 44"
      width="56"
      height="56"
      role="img"
      aria-label={`${percent}% of parcel space in use`}
    >
      <circle
        cx="22"
        cy="22"
        r="18"
        fill="none"
        style={{ stroke: 'var(--color-well)' }}
        strokeWidth="6"
      />
      <circle
        cx="22"
        cy="22"
        r="18"
        fill="none"
        style={{ stroke: color }}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${((Math.min(percent, 100) / 100) * c).toFixed(1)} ${c}`}
        transform="rotate(-90 22 22)"
      />
      <text
        x="22"
        y="26"
        textAnchor="middle"
        fontSize="11"
        fontWeight="800"
        style={{ fill: 'var(--color-ink)' }}
      >
        {percent}%
      </text>
    </svg>
  );
}

export type Point = { date: string; value: number };

const axis = { fontSize: 12, fill: 'var(--color-sub)', fontFamily: 'inherit' };

/**
 * The drawer's big chart. Recharts' own animation stays off (TECH-STACK Motion): the drawer's
 * Motion reveal is the only movement, so reduced motion is one switch.
 */
export function HeroChart({
  points,
  kind,
  color,
  label,
  format,
}: {
  points: Point[];
  kind: 'area' | 'bar';
  color: string;
  label: string;
  format: (value: number) => string;
}) {
  const data = points.map((p) => ({ ...p, day: formatDay(p.date) }));
  const common = {
    data,
    margin: { top: 8, right: 8, bottom: 0, left: 0 },
    accessibilityLayer: true,
  };
  const children = [
    <CartesianGrid key="g" vertical={false} stroke="var(--color-hair2)" />,
    <XAxis
      key="x"
      dataKey="day"
      tick={axis}
      tickLine={false}
      axisLine={false}
      interval="preserveStartEnd"
      minTickGap={24}
    />,
    <YAxis
      key="y"
      tick={axis}
      tickLine={false}
      axisLine={false}
      width={56}
      tickFormatter={format}
      allowDecimals={false}
    />,
    <Tooltip
      key="t"
      formatter={(value) => [format(Number(value)), label]}
      contentStyle={{
        borderRadius: 10,
        border: '1px solid var(--color-hair)',
        background: 'var(--color-sheet)',
        fontSize: 13,
      }}
      labelStyle={{ fontWeight: 800, color: 'var(--color-ink)' }}
    />,
  ];
  return (
    <div role="img" aria-label={label} className="h-[230px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        {kind === 'bar' ? (
          <BarChart {...common}>
            {children}
            <Bar
              dataKey="value"
              fill={color}
              radius={[3, 3, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        ) : (
          <AreaChart {...common}>
            {children}
            <Area
              dataKey="value"
              type="monotone"
              stroke={color}
              strokeWidth={2}
              fill={`color-mix(in srgb, ${color} 12%, transparent)`}
              isAnimationActive={false}
            />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

export type Series = {
  key: string;
  label: string;
  color: string;
  /** Hatched over its colour, so neighbours stay apart for colour-blind readers. */
  hatch?: boolean;
  values: number[];
};

const tooltipStyle = {
  contentStyle: {
    borderRadius: 10,
    border: '1px solid var(--color-hair)',
    background: 'var(--color-sheet)',
    fontSize: 13,
  },
  labelStyle: { fontWeight: 800, color: 'var(--color-ink)' },
} as const;

/**
 * Stacked columns, one per day (or weekday), with an optional dashed line for the same days of the
 * previous period. Recharts' own animation stays off (TECH-STACK Motion).
 */
export function StackedColumns({
  labels,
  series,
  previous,
  previousLabel = 'Previous period',
  highlight,
  format,
  label,
  height = 220,
}: {
  labels: string[];
  series: Series[];
  previous?: number[];
  previousLabel?: string;
  highlight?: number;
  format: (value: number) => string;
  label: string;
  height?: number;
}) {
  const data = labels.map((day, i) => ({
    day,
    ...Object.fromEntries(series.map((s) => [s.key, s.values[i] ?? 0])),
    ...(previous ? { previous: previous[i] ?? 0 } : {}),
  }));
  return (
    <div role="img" aria-label={label} className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          accessibilityLayer
          barCategoryGap="22%"
        >
          <defs>
            {series
              .filter((s) => s.hatch)
              .map((s) => (
                <pattern
                  key={s.key}
                  id={`hatch-${s.key}`}
                  width="5"
                  height="5"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect width="5" height="5" fill={s.color} />
                  <rect width="1.6" height="5" fill="var(--color-hatch)" />
                </pattern>
              ))}
          </defs>
          <CartesianGrid vertical={false} stroke="var(--color-hair2)" />
          <XAxis
            dataKey="day"
            tick={axis}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis
            tick={axis}
            tickLine={false}
            axisLine={false}
            width={56}
            tickFormatter={format}
            allowDecimals={false}
          />
          <Tooltip
            formatter={(value, name) => [
              format(Number(value)),
              name === 'previous'
                ? previousLabel
                : (series.find((s) => s.key === name)?.label ?? name),
            ]}
            {...tooltipStyle}
          />
          {series.map((s, k) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.key}
              stackId="days"
              fill={s.hatch ? `url(#hatch-${s.key})` : s.color}
              radius={k === series.length - 1 ? [3, 3, 0, 0] : 0}
              isAnimationActive={false}
              fillOpacity={1}
              shape={
                highlight === undefined
                  ? undefined
                  : (props: {
                      index?: number;
                      x?: number;
                      y?: number;
                      width?: number;
                      height?: number;
                      fill?: string;
                    }) => (
                      <rect
                        x={props.x}
                        y={props.y}
                        width={props.width}
                        height={props.height}
                        fill={props.fill}
                        opacity={props.index === highlight ? 1 : 0.45}
                      />
                    )
              }
            />
          ))}
          {previous && (
            <Line
              dataKey="previous"
              name="previous"
              type="monotone"
              stroke="var(--color-sub)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              dot={false}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** A ring split by share, its total in the middle; each slice is named in the aria label. */
export function Donut({
  parts,
  total,
  label,
  size = 104,
}: {
  parts: { color: string; value: number }[];
  total: string;
  label: string;
  size?: number;
}) {
  const sum = parts.reduce((a, p) => a + p.value, 0) || 1;
  const shares = parts.map((p) => (p.value / sum) * 100);
  const starts = shares.map((_, i) =>
    shares.slice(0, i).reduce((a, b) => a + b, 0),
  );
  return (
    <svg
      viewBox="0 0 42 42"
      width={size}
      height={size}
      role="img"
      aria-label={label}
    >
      <circle
        cx="21"
        cy="21"
        r="15.9"
        fill="none"
        style={{ stroke: 'var(--color-well)' }}
        strokeWidth="7"
      />
      {parts.map((p, i) =>
        p.value ? (
          <circle
            key={i}
            cx="21"
            cy="21"
            r="15.9"
            fill="none"
            style={{ stroke: p.color }}
            strokeWidth="7"
            strokeDasharray={`${Math.max(shares[i]! - 0.8, 0).toFixed(2)} ${(100 - shares[i]! + 0.8).toFixed(2)}`}
            strokeDashoffset={(25 - starts[i]!).toFixed(2)}
          />
        ) : null,
      )}
      <text
        x="21"
        y="23.5"
        textAnchor="middle"
        fontSize="7"
        fontWeight="800"
        style={{ fill: 'var(--color-ink)' }}
      >
        {total}
      </text>
    </svg>
  );
}
