import type { Store } from '@/features/booking/booking-api';
import { storePreview } from '@/features/discovery/live-stores';
import { weekRows } from '@/components/ui/storefront';

const day = (weekday: number, opens = '08:00:00', closes = '21:00:00') => ({
  weekday,
  is_closed: false,
  opens_at: opens as string | null,
  closes_at: closes as string | null,
});
const closed = (weekday: number) => ({
  weekday,
  is_closed: true,
  opens_at: null as string | null,
  closes_at: null as string | null,
});
const week = [1, 2, 3, 4, 5].map((d) => day(d)).concat([closed(6), closed(7)]);

afterEach(() => jest.useRealTimers());

it('folds identical days into one row and keeps today on its own row', () => {
  expect(weekRows(week, 3)).toEqual([
    { label: 'Mon – Tue', value: '8 AM – 9 PM', today: false },
    { label: 'Wed', value: '8 AM – 9 PM', today: true },
    { label: 'Thu – Fri', value: '8 AM – 9 PM', today: false },
    { label: 'Sat – Sun', value: 'Closed', today: false },
  ]);
  // A different day splits the run; it never merges across it.
  const split = weekRows([day(1), day(2, '09:00:00'), day(3)], 7);
  expect(split.map((r) => r.label)).toEqual([
    'Mon',
    'Tue',
    'Wed',
    'Thu – Sat',
    'Sun',
  ]);
});

it("reads today's hours on the API's ISO week, Sunday included", () => {
  jest.useFakeTimers({ now: new Date('2026-10-11T04:00:00Z') }); // Sunday noon in Manila
  const store = {
    id: 1,
    name: 'Store',
    longitude: 0,
    latitude: 0,
    is_bookable: true,
    ratings: { average: null, count: 0 },
    has_photo: false,
    operating_hours: [...week.slice(0, 6), day(7, '10:30:00', '18:00:00')],
  } as unknown as Store;
  const preview = storePreview(store);
  expect(preview.hours).toBe('10:30 AM – 6 PM');
  expect(preview.operatingHours.at(-1)).toMatchObject({ weekday: 7 });
});
