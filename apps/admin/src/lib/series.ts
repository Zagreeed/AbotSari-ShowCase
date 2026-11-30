import { eachDay } from '@/lib/format';

import type { Point } from '@/components/charts';
export type Range = { from: string; to: string };

/** A Manila-day map from the API, as one point per day of the range (days without rows are 0). */
export function daily(
  byDay: Record<string, number | string> | undefined,
  range: Range,
): Point[] {
  return eachDay(range.from, range.to).map((date) => ({
    date,
    value: Number(byDay?.[date] ?? 0),
  }));
}

/** A running total that ends at `total`, built from what was added each day. */
export function cumulative(total: number, added: Point[]): Point[] {
  let running = total - added.reduce((sum, p) => sum + p.value, 0);
  return added.map((p) => ({ date: p.date, value: (running += p.value) }));
}

/** The best day of a series, or null when every day is 0. */
export function bestDay(points: Point[]): Point | null {
  const best = points.reduce<Point | null>(
    (top, p) => (!top || p.value > top.value ? p : top),
    null,
  );
  return best && best.value > 0 ? best : null;
}

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** The weekday with the most rows on average, or null with under two weeks of data to compare. */
export function busiestWeekday(points: Point[]): string | null {
  if (points.length < 14 || points.every((p) => !p.value)) return null;
  const totals = Array.from({ length: 7 }, () => ({ sum: 0, days: 0 }));
  for (const p of points) {
    const day = new Date(`${p.date}T12:00:00+08:00`).getUTCDay();
    totals[day]!.sum += p.value;
    totals[day]!.days += 1;
  }
  const averages = totals.map((t) => (t.days ? t.sum / t.days : 0));
  return WEEKDAYS[averages.indexOf(Math.max(...averages))]!;
}

/** Share of each booking type, rounded so the three add up to 100. */
export function typeShares(
  byType: Record<string, number> | undefined,
): { walkIn: number; scheduled: number; onDemand: number } | null {
  const walkIn = byType?.walk_in ?? 0;
  const scheduled = byType?.pre_scheduled ?? 0;
  const onDemand = byType?.on_demand ?? 0;
  const total = walkIn + scheduled + onDemand;
  if (!total) return null;
  const w = Math.round((walkIn / total) * 100);
  const s = Math.round((scheduled / total) * 100);
  return { walkIn: w, scheduled: s, onDemand: 100 - w - s };
}

export { plural } from '@/lib/format';
