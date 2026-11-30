import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getApiClient } from '@/lib/api-client';
import { result } from '@/features/booking/booking-api';
import { addDays, daysBetween, manilaToday } from '@/features/booking/draft';
import { weekRange } from '../owner-home';
import type { components } from '@/generated/api';

const client = () => getApiClient();

export type Range = { from: string; to: string };
export type Period = 'day' | 'week' | 'month' | 'custom';
export type Transaction = components['schemas']['TransactionResource'];

/** The server takes at most this many days in one window (TransactionIndexRequest). */
export const MAX_RANGE_DAYS = 366;
/** Coins per day are drawn one bar a day, so only for a short window. */
export const MAX_DAY_BARS = 31;

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const day = (date: string) => Number(date.slice(8, 10));
const month = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1] ?? '';

/**
 * "14-20 Sep", "28 Sep - 3 Oct", "20 Sep", with the year only when the window crosses one. Built
 * from the date string itself: Hermes formats ranges badly (see hermes-no-tolocalestring-date).
 */
export function shortRange({ from, to }: Range) {
  const year = from.slice(0, 4) !== to.slice(0, 4);
  const one = (date: string) =>
    `${day(date)} ${month(date)}${year ? ` ${date.slice(0, 4)}` : ''}`;
  if (from === to) return one(from);
  if (!year && from.slice(0, 7) === to.slice(0, 7))
    return `${day(from)}-${day(to)} ${month(to)}`;
  return `${one(from)} - ${one(to)}`;
}
/** "20 Sep" for one ISO instant, in Philippine time. */
export const dayMonth = (iso: string | null | undefined) => {
  if (!iso) return '';
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
  }).format(new Date(iso));
  return `${day(date)} ${month(date)}`;
};
/** The one-letter weekday for a bar ("M"), from the ISO weekday so Hermes never formats it. */
export const weekdayLetter = (date: string) =>
  ['M', 'T', 'W', 'T', 'F', 'S', 'S'][
    (((Math.floor(Date.parse(`${date}T12:00:00Z`) / 86400000) + 3) % 7) + 7) % 7
  ];

const lastDayOf = (date: string) =>
  addDays(`${addDays(`${date.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1);

/** The window a tab shows, and the one it is compared with. */
export function windowsFor(
  period: Period,
  custom?: Range,
  today = manilaToday(),
): { range: Range; previous: Range } {
  if (period === 'day')
    return {
      range: { from: today, to: today },
      previous: { from: addDays(today, -1), to: addDays(today, -1) },
    };
  if (period === 'week') {
    const range = weekRange(today);
    return {
      range,
      previous: { from: addDays(range.from, -7), to: addDays(range.to, -7) },
    };
  }
  if (period === 'month') {
    const range = { from: `${today.slice(0, 7)}-01`, to: today };
    const start = `${addDays(range.from, -1).slice(0, 7)}-01`;
    const end = lastDayOf(start);
    // The same days last month, cut at its last day: 1-31 Aug against 1-30 Sep's first 30.
    const same = `${start.slice(0, 8)}${String(day(today)).padStart(2, '0')}`;
    return { range, previous: { from: start, to: same > end ? end : same } };
  }
  const range = custom ?? { from: today, to: today };
  const length = daysBetween(range.from, range.to) + 1;
  return {
    range,
    previous: {
      from: addDays(range.from, -length),
      to: addDays(range.from, -1),
    },
  };
}

/** What the comparison is called on the door sign and the legend. */
export function previousName(period: Period, previous: Range) {
  return period === 'day'
    ? 'Yesterday'
    : period === 'week'
      ? 'Last week'
      : period === 'month'
        ? 'Last month'
        : shortRange(previous);
}

export const earningsKey = (range: Range) =>
  ['store-owner', 'earnings', range] as const;

/** `GET /store-owner/earnings`: the window's total, its parts, its days and how shoppers paid. */
export function useEarningsWindow(range: Range | undefined) {
  return useQuery({
    queryKey: earningsKey(range ?? { from: '', to: '' }),
    queryFn: () =>
      result(
        client().GET('/store-owner/earnings', {
          params: { query: range! },
        }),
      ).then((r) => r.data),
    enabled: !!range,
  });
}

/** The completed bookings of a window, newest first: the same bookings `/earnings` counts. */
export function useLedger(range: Range, perPage = 15) {
  return useInfiniteQuery({
    queryKey: ['store-owner', 'transactions', range, perPage],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      result(
        client().GET('/store-owner/transactions', {
          params: {
            query: {
              status: 'completed',
              sort: 'newest',
              per_page: perPage,
              ...range,
              page: pageParam,
            },
          },
        }),
      ),
    getNextPageParam: (last) =>
      last.meta.current_page < last.meta.last_page
        ? last.meta.current_page + 1
        : undefined,
  });
}

/** Home's counts: parcels held and on the way. */
export const useDashboard = () =>
  useQuery({
    queryKey: ['store-owner', 'dashboard'],
    queryFn: () =>
      result(client().GET('/store-owner/dashboard/summary')).then(
        (r) => r.data,
      ),
  });

/** Receipts the owner still has to confirm; only the count is read. */
export const usePaymentsToConfirm = () =>
  useQuery({
    queryKey: [
      'store-owner',
      'payment-references',
      { status: 'submitted', per_page: 1 },
    ],
    queryFn: () =>
      result(
        client().GET('/store-owner/payment-references', {
          params: { query: { status: 'submitted', per_page: 1 } },
        }),
      ).then((r) => r.meta.total),
  });
