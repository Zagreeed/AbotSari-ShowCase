import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type Box, flyBox } from '@/lib/geo';
import { renderApp, signIn } from '@/test/render';
import { server, url } from '@/test/server';

import type {
  AreasData,
  BookingsData,
  FindingsData,
  MoneyData,
  RatingsData,
  SpaceData,
} from './scope';
import {
  clampView,
  fanOut,
  MAX_ZOOM,
  streetBox,
  zoomAbout,
} from './ExploreMap';
import { scopeParams, searchSchema } from './scope';

const at = (request: Request) => new URL(request.url).searchParams;

const child = (
  code: string,
  name: string,
  stores: number,
  extra: Partial<AreasData['children'][number]> = {},
) => ({
  code,
  name,
  stores,
  listed_stores: stores,
  matching_stores: stores,
  booked_shoppers: stores * 30,
  previous_booked_shoppers: stores * 20,
  credit_sales: '0.00',
  ...extra,
});

const PATHS: Record<string, AreasData['scope']['path']> = {
  '700000000': [
    { level: 'region', code: '700000000', name: 'Central Visayas' },
  ],
  '730600000': [
    { level: 'region', code: '700000000', name: 'Central Visayas' },
    { level: 'province', code: '702200000', name: 'Cebu' },
    { level: 'city', code: '730600000', name: 'Cebu City' },
  ],
  '730600032': [
    { level: 'region', code: '700000000', name: 'Central Visayas' },
    { level: 'province', code: '702200000', name: 'Cebu' },
    { level: 'city', code: '730600000', name: 'Cebu City' },
    { level: 'barangay', code: '730600032', name: 'Inayawan' },
  ],
};

function areas(request: Request): AreasData {
  const q = at(request);
  const area = q.get('area');
  const level = q.get('level') ?? 'network';
  const lowOnly = q.get('store_status') === 'low_credit';
  const children =
    level === 'network'
      ? [
          child('700000000', 'Central Visayas', 63, {
            matching_stores: lowOnly ? 6 : 63,
          }),
          child('1300000000', 'National Capital Region', 14, {
            matching_stores: lowOnly ? 0 : 14,
          }),
          child('100000000', 'Ilocos Region', 0),
        ]
      : level === 'region'
        ? [child('702200000', 'Cebu', 63)]
        : level === 'city'
          ? [child('730600041', 'Lahug', 12), child('730600032', 'Inayawan', 4)]
          : [];
  const path = area ? (PATHS[area] ?? []) : [];
  return {
    range: { from: q.get('from') ?? '', to: q.get('to') ?? '' },
    previous_range: { from: '2026-09-02', to: '2026-10-01' },
    scope: {
      level,
      code: area,
      name: path.at(-1)?.name ?? 'Whole network',
      path,
    },
    child_level: {
      network: 'region',
      region: 'province',
      province: 'city',
      city: 'barangay',
      barangay: 'store',
    }[level]!,
    totals: {
      stores: 77,
      listed_stores: 70,
      matching_stores: lowOnly ? 6 : 77,
      by_status: { listed: 70, not_listed: 7, low_credit: 6, near_full: 3 },
      booked_shoppers: 2310,
      previous_booked_shoppers: 1540,
      credit_sales: '21400.00',
      previous_credit_sales: '19100.00',
      space: { maximum: 500, reserved: 85, held: 150 },
    },
    network: { stores: 77, booked_shoppers: 2310, credit_sales: '21400.00' },
    children,
    stores:
      level === 'barangay'
        ? [
            {
              id: 7,
              name: "Inday's Sari-Sari",
              latitude: 10.27,
              longitude: 123.86,
              listed: true,
              low_credit: false,
              near_full: false,
              matches: true,
              credits_available: 22,
              bookings: 14,
            },
            {
              id: 8,
              name: 'Nanay Lita Mini Mart',
              latitude: 10.272,
              longitude: 123.858,
              listed: true,
              low_credit: true,
              near_full: false,
              matches: true,
              credits_available: 3,
              bookings: 11,
            },
          ]
        : [],
    unplaced_stores: 0,
  };
}

function bookings(request: Request): BookingsData {
  const q = at(request);
  const from = q.get('from') ?? '';
  const to = q.get('to') ?? '';
  return {
    range: { from, to },
    previous_range: { from: '2026-09-02', to: '2026-10-01' },
    total: 1284,
    previous_total: 1047,
    network_total: 1284,
    by_type: { walk_in: 512, pre_scheduled: 421, on_demand: 351 },
    previous_by_type: { walk_in: 480, pre_scheduled: 400, on_demand: 167 },
    by_status: { completed: 1031 },
    by_day: { '2026-10-30': 40, '2026-10-31': 22 },
    previous_by_day: { '2026-09-30': 35 },
    by_day_by_type: {
      '2026-10-30': { walk_in: 16, pre_scheduled: 13, on_demand: 11 },
    },
    by_weekday_by_type: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
      weekday,
      walk_in: weekday === 6 ? 90 : 60,
      pre_scheduled: 50,
      on_demand: 40,
    })),
    funnel: {
      requested: 1284,
      answered: 1246,
      accepted: 1175,
      paid: 1095,
      picked_up: 1031,
      not_answered: { expired: 29, waiting: 9, other: 0 },
      declined: 71,
      unpaid: { waiting_payment: 22, cancelled: 58 },
      after_paid: { active: 64, not_picked_up: 0 },
    },
    by_area: {
      '700000000': { bookings: 910, previous: 800 },
      '1300000000': { bookings: 188, previous: 190 },
    },
    top_stores: [
      {
        id: 11,
        name: 'JM Sari-Sari',
        barangay: 'Lahug',
        city: 'Cebu City',
        bookings: 188,
        previous_bookings: 160,
      },
    ],
  } as BookingsData;
}

const money: MoneyData = {
  range: { from: '2026-10-02', to: '2026-10-31' },
  currency: 'PHP',
  credit_sales: {
    total: '21400.00',
    previous_total: '19100.00',
    purchases: 46,
    by_day: { '2026-10-24': '1480.00' },
    by_day_by_plan: { '2026-10-24': { bossing: '800.00', suki: '680.00' } },
    by_plan: [
      { code: 'bossing', name: 'Bossing', purchases: 16, total: '12800.00' },
      { code: 'suki', name: 'Suki', purchases: 20, total: '6800.00' },
      { code: 'sakto', name: 'Sakto', purchases: 10, total: '1800.00' },
    ],
  },
  store_fees: {
    total: '48210.00',
    service_fee: '45000.00',
    cod_conversion_fee: '3210.00',
    bookings: 1100,
    by_day: {},
  },
  cod_handled: { total: '312640.00', parcels: 480, by_day: {} },
  deferred_cod: {
    not_yet_due: '7950.00',
    overdue: '650.00',
    defaulted: '650.00',
    shoppers_late: 3,
  },
} as MoneyData;

const findings: FindingsData = {
  range: { from: '2026-10-02', to: '2026-10-31' },
  previous_range: { from: '2026-09-02', to: '2026-10-01' },
  findings: [
    {
      key: 'near_full',
      count: 6,
      change_pct: null,
      type: null,
      stores: [
        {
          id: 12,
          name: 'Tindahan ni Rosa',
          barangay: 'Lahug',
          percent: 100,
          credits: null,
        },
        {
          id: 13,
          name: 'Aling Nena Store',
          barangay: 'Banilad',
          percent: 92,
          credits: null,
        },
      ],
      areas: [],
      days: { current: {}, previous: {} },
    },
    {
      key: 'fastest_growing_type',
      count: 351,
      change_pct: 18.2,
      type: 'on_demand',
      stores: [],
      areas: [],
      days: { current: { '2026-10-30': 11 }, previous: {} },
    },
  ],
} as FindingsData;

const space: SpaceData = {
  capacity: { maximum: 30, reserved: 2, held: 13 },
  bands: { ninety: 1, seventy_five: 0, fifty: 1, under_fifty: 1, unset: 0 },
  stores: [
    {
      id: 12,
      name: 'Tindahan ni Rosa',
      barangay: 'Lahug',
      city: 'Cebu City',
      maximum: 10,
      held: 7,
      reserved: 2,
    },
    {
      id: 14,
      name: 'Half Store',
      barangay: 'Mabolo',
      city: 'Cebu City',
      maximum: 10,
      held: 5,
      reserved: 0,
    },
  ],
  stages: {
    pending_review: 4,
    changes_requested: 2,
    listed: 86,
    not_listed: 11,
  },
};

const ratings: RatingsData = {
  range: { from: '2026-10-02', to: '2026-10-31' },
  total: 612,
  visible: 603,
  hidden: 9,
  average: 4.6,
  by_score: { '1': 11, '2': 14, '3': 37, '4': 116, '5': 434 },
  low: 25,
  most_low: [
    {
      id: 15,
      name: "Bebot's Mini Mart",
      barangay: 'Mabolo',
      city: 'Cebu City',
      listed: true,
      low: 3,
      average: 4.1,
    },
  ],
} as RatingsData;

const page = (data: unknown[]) => ({
  data,
  meta: {
    current_page: 1,
    last_page: 1,
    per_page: 15,
    total: data.length,
    from: 1,
    to: data.length,
  },
  links: {},
});

function mockAnalytics(overrides: { bookingsFail?: boolean } = {}) {
  server.use(
    http.get(url('/admin/analytics/areas'), ({ request }) =>
      HttpResponse.json({ data: areas(request) }),
    ),
    http.get(url('/admin/analytics/bookings'), ({ request }) =>
      overrides.bookingsFail
        ? HttpResponse.json({ message: 'Server error.' }, { status: 500 })
        : HttpResponse.json({ data: bookings(request) }),
    ),
    http.get(url('/admin/analytics/money'), () =>
      HttpResponse.json({ data: money }),
    ),
    http.get(url('/admin/analytics/findings'), () =>
      HttpResponse.json({ data: findings }),
    ),
    http.get(url('/admin/analytics/space'), () =>
      HttpResponse.json({ data: space }),
    ),
    http.get(url('/admin/analytics/ratings'), () =>
      HttpResponse.json({ data: ratings }),
    ),
    http.get(url('/admin/analytics/places'), ({ request }) => {
      const q = at(request);
      if (q.get('search'))
        return HttpResponse.json({
          data: [
            {
              level: 'city',
              code: '730600000',
              name: 'Cebu City',
              path: 'Cebu, Central Visayas',
              stores: 63,
            },
          ],
        });
      if (q.get('area') === '700000000')
        return HttpResponse.json({
          data: [
            {
              level: 'province',
              code: '702200000',
              name: 'Cebu',
              path: 'Central Visayas',
              stores: 63,
            },
          ],
        });
      return HttpResponse.json({
        data: [
          {
            level: 'region',
            code: '700000000',
            name: 'Central Visayas',
            path: '',
            stores: 63,
          },
          {
            level: 'region',
            code: '1300000000',
            name: 'National Capital Region',
            path: '',
            stores: 14,
          },
        ],
      });
    }),
    http.get(url('/admin/plans'), () =>
      HttpResponse.json(
        page([
          {
            id: 1,
            code: 'sakto',
            name: 'Sakto',
            parcel_credits: 20,
            price: '180.00',
            currency: 'PHP',
            is_active: true,
            created_at: null,
            updated_at: null,
          },
          {
            id: 2,
            code: 'suki',
            name: 'Suki',
            parcel_credits: 40,
            price: '340.00',
            currency: 'PHP',
            is_active: true,
            created_at: null,
            updated_at: null,
          },
          {
            id: 3,
            code: 'bossing',
            name: 'Bossing',
            parcel_credits: 100,
            price: '800.00',
            currency: 'PHP',
            is_active: true,
            created_at: null,
            updated_at: null,
          },
          {
            id: 4,
            code: 'pasko',
            name: 'Pasko Promo',
            parcel_credits: 30,
            price: '240.00',
            currency: 'PHP',
            is_active: false,
            created_at: null,
            updated_at: null,
          },
        ]),
      ),
    ),
    http.get(url('/admin/accounts/counts'), () =>
      HttpResponse.json({
        data: {
          all: 4398,
          active: 4352,
          not_verified: 39,
          deactivated: 7,
          cod_overdue: { count: 3, amount: '1300.00' },
        },
      }),
    ),
  );
}

function capture(path: string) {
  const asked: URLSearchParams[] = [];
  server.events.on('request:start', ({ request }) => {
    if (new URL(request.url).pathname.endsWith(path))
      asked.push(new URL(request.url).searchParams);
  });
  return asked;
}

afterEach(() => server.events.removeAllListeners());

describe('the analytics scope in the URL', () => {
  it('keeps a place only with its level and turns presets into Manila days', () => {
    const search = searchSchema.parse({
      tab: 'nope',
      area: 700000000,
      level: 'region',
      stores: 'low_credit,bogus',
      period: '7d',
    });
    expect(search).toMatchObject({
      tab: 'explore',
      area: '700000000',
      stores: 'low_credit',
    });
    expect(scopeParams(search, '2026-10-31')).toEqual({
      from: '2026-10-25',
      to: '2026-10-31',
      level: 'region',
      area: '700000000',
      store_status: 'low_credit',
    });
    expect(
      scopeParams(searchSchema.parse({ area: '700000000' }), '2026-10-31'),
    ).toEqual({ from: '2026-10-02', to: '2026-10-31' });
    // A custom range past today or over 366 days falls back to 30 days.
    expect(
      scopeParams(
        searchSchema.parse({
          period: 'custom',
          from: '2025-01-01',
          to: '2026-10-31',
        }),
        '2026-10-31',
      ).from,
    ).toBe('2026-10-02');
  });
});

describe('Explore', () => {
  it('maps the network by region and drills into a region, saying where it went', async () => {
    signIn();
    mockAnalytics();
    const { router } = renderApp('/analytics');
    expect(
      await screen.findByRole('heading', { name: 'Philippines, by region' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Analytics' }),
    ).toBeTruthy();
    // The tarp leads with the biggest finding; the side panel opens it.
    expect(screen.getAllByText('6 stores 90% full or more').length).toBe(2);
    const area = await screen.findByRole(
      'link',
      {
        name: 'Central Visayas, 63 stores. Open',
      },
      { timeout: 5000 },
    );
    expect(screen.queryByRole('link', { name: /Ilocos Region/ })).toBeNull();
    const chips = screen.getByRole('group', { name: 'In this selection' });
    expect(within(chips).getByText('1,284')).toBeTruthy();
    expect(within(chips).getByText('₱21,400')).toBeTruthy();

    await userEvent.setup().click(area);
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        level: 'region',
        area: '700000000',
      }),
    );
  });

  it('opens a region by keyboard, announces it and focuses the map heading', async () => {
    signIn();
    mockAnalytics();
    renderApp('/analytics');
    const area = await screen.findByRole(
      'link',
      {
        name: 'Central Visayas, 63 stores. Open',
      },
      { timeout: 5000 },
    );
    area.focus();
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
    await userEvent.setup().keyboard('{Enter}');
    await waitFor(() =>
      expect(document.activeElement?.textContent).toBe(
        'Central Visayas, by province',
      ),
    );
    // The drill must not scroll the page up to the heading, off the map.
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    focusSpy.mockRestore();
    expect(
      screen.getByText('Showing Central Visayas, by province. 77 stores.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /Up to Philippines/ }),
    ).toBeTruthy();
  });

  it('keeps the picked area lit while the rest dims until its place loads', async () => {
    signIn();
    mockAnalytics();
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    server.use(
      http.get(url('/admin/analytics/areas'), async ({ request }) => {
        if (at(request).get('area') === '700000000') await gate;
        return HttpResponse.json({ data: areas(request) });
      }),
    );
    renderApp('/analytics');
    const area = await screen.findByRole(
      'link',
      { name: 'Central Visayas, 63 stores. Open' },
      { timeout: 5000 },
    );
    await userEvent.setup().click(area);
    await waitFor(() => expect(area.getAttribute('class')).toContain('picked'));
    expect(area.closest('svg')?.getAttribute('class')).toContain('waiting');
    release();
    expect(
      await screen.findByRole(
        'heading',
        { name: 'Central Visayas, by province' },
        { timeout: 5000 },
      ),
    ).toBeTruthy();
  });

  it('draws a barangay’s stores as dots on its street map that open the store', async () => {
    signIn();
    mockAnalytics();
    server.use(
      http.get(url('/admin/stores/:id'), () =>
        HttpResponse.json({ message: 'Not found.' }, { status: 404 }),
      ),
    );
    const { router } = renderApp('/analytics?level=barangay&area=730600032');
    const store = await screen.findByRole(
      'link',
      {
        name: 'Nanay Lita Mini Mart: Low on credits, 11 bookings, 3 credits. Open store',
      },
      { timeout: 5000 },
    );
    expect(
      screen.getByRole('radio', { name: /Stores/ }).hasAttribute('disabled') ||
        screen
          .getByRole('radiogroup', { name: 'Shade areas by' })
          .getAttribute('aria-disabled'),
    ).toBeTruthy();
    expect(
      screen.getByText('Store level: each store is drawn on the map.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'OpenStreetMap contributors' }),
    ).toHaveProperty('href', 'https://www.openstreetmap.org/copyright');
    await userEvent.setup().click(store);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/stores/8'),
    );
  });

  it('flies a barangay map to street level and back, and a new place opens at its overview', async () => {
    signIn();
    mockAnalytics();
    const user = userEvent.setup();
    const { router } = renderApp('/analytics?level=barangay&area=730600032');
    const chip = await screen.findByRole(
      'button',
      { name: /Zoom to the \d+ stores/ },
      { timeout: 5000 },
    );
    expect(
      screen.getByRole('button', { name: 'Zoom out to all of Inayawan' }),
    ).toHaveProperty('disabled', true);
    await user.click(chip);
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ zoom: 'street' }),
    );
    expect(
      await screen.findByRole('button', { name: 'All of Inayawan' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Zoom in to the stores' }),
    ).toHaveProperty('disabled', true);
    await user.click(
      screen.getByRole('button', { name: 'Zoom out to all of Inayawan' }),
    );
    await waitFor(() =>
      expect(router.state.location.search).not.toHaveProperty('zoom'),
    );

    router.history.push('/analytics?level=barangay&area=730600032&zoom=street');
    await screen.findByRole('button', { name: 'All of Inayawan' });
    await user.click(screen.getByRole('button', { name: /Up to Cebu City/ }));
    await waitFor(() =>
      expect(router.state.location.search).not.toHaveProperty('zoom'),
    );
  });

  it('names an area only on hover or focus, and zooms a city in and back out', async () => {
    signIn();
    mockAnalytics();
    renderApp('/analytics?level=city&area=730600000');
    const lahug = await screen.findByRole(
      'link',
      { name: /^Lahug, / },
      { timeout: 5000 },
    );
    // No names until an area is pointed at.
    expect(screen.queryAllByTestId('area-name')).toHaveLength(0);
    fireEvent.pointerEnter(lahug);
    expect(screen.getByTestId('area-name').textContent).toContain('Lahug');
    fireEvent.pointerLeave(lahug);
    expect(screen.queryAllByTestId('area-name')).toHaveLength(0);
    fireEvent.focus(lahug);
    expect(screen.getByTestId('area-name').textContent).toContain('Lahug');

    const svg = lahug.closest('svg')!;
    const height = () => Number(svg.getAttribute('viewBox')!.split(' ')[3]);
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>('button', { name: 'Zoom out' })
          .disabled,
      ).toBe(true),
    );
    const whole = height();
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'Zoom in on Cebu City' }),
    );
    expect(height()).toBeCloseTo(whole / 1.5, 3);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Zoom out' })
        .disabled,
    ).toBe(false);
    await user.click(screen.getByRole('button', { name: 'All of Cebu City' }));
    await waitFor(() => expect(height()).toBeCloseTo(whole, 3));
    expect(
      screen.queryByRole('button', { name: 'All of Cebu City' }),
    ).toBeNull();
  });

  it('keeps the dots when a barangay has no street file', async () => {
    signIn();
    mockAnalytics();
    server.use(
      http.get(
        '*/geo/streets/:code',
        () => new HttpResponse(null, { status: 404 }),
      ),
    );
    renderApp('/analytics?level=barangay&area=730600032');
    expect(
      await screen.findByRole(
        'link',
        { name: /^Nanay Lita Mini Mart: Low on credits/ },
        { timeout: 5000 },
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole('link', { name: 'OpenStreetMap contributors' }),
    ).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps stores and shoppers when bookings fail, and says why the Bookings shading is off', async () => {
    signIn();
    mockAnalytics({ bookingsFail: true });
    renderApp('/analytics');
    expect(
      await screen.findByText(
        "Booking figures didn't load",
        {},
        { timeout: 8000 },
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Central Visayas, 63 stores. Open' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('radio', { name: 'Bookings' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(screen.getByText(/so areas are ranked by stores/)).toBeTruthy();
  }, 15000);

  it('shows the empty filter state with a way out', async () => {
    signIn();
    mockAnalytics();
    server.use(
      http.get(url('/admin/analytics/areas'), ({ request }) =>
        HttpResponse.json({
          data: {
            ...areas(request),
            totals: { ...areas(request).totals, matching_stores: 0 },
          },
        }),
      ),
    );
    const { router } = renderApp('/analytics?stores=near_full');
    await userEvent
      .setup()
      .click(
        await screen.findByRole('button', { name: 'Clear store filters' }),
      );
    await waitFor(() =>
      expect(router.state.location.search.stores).toBeUndefined(),
    );
  });

  it('opens a finding in its sheet with what to do', async () => {
    signIn();
    mockAnalytics();
    renderApp('/analytics?finding=near_full');
    const sheet = await screen.findByRole('dialog', {
      name: '6 stores 90% full or more',
    });
    expect(
      within(sheet).getByRole('link', { name: 'Tindahan ni Rosa' }),
    ).toBeTruthy();
    expect(
      within(sheet).getByText(/90% of its parcel space right now/),
    ).toBeTruthy();
    expect(
      within(sheet)
        .getByRole('link', { name: /See them in Stores/ })
        .getAttribute('href'),
    ).toBe('/stores?filter=near_full');
  });
});

describe('the filter bar', () => {
  it('narrows every request by place, store status and period, and resets', async () => {
    signIn();
    mockAnalytics();
    const asked = capture('/analytics/areas');
    const { router } = renderApp('/analytics');
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Philippines, by region' });

    await user.click(
      screen.getByRole('button', { name: 'Location: Philippines' }),
    );
    await user.type(
      await screen.findByRole('searchbox', { name: /Search a region/ }),
      'Cebu',
    );
    await user.click(await screen.findByRole('button', { name: /Cebu City/ }));
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        level: 'city',
        area: '730600000',
      }),
    );

    await user.click(
      screen.getByRole('button', { name: 'Stores: All statuses' }),
    );
    await user.click(
      await screen.findByRole('checkbox', { name: /Low on credits/ }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Show matching stores' }),
    );
    await waitFor(() =>
      expect(asked.at(-1)?.get('store_status')).toBe('low_credit'),
    );
    expect(asked.at(-1)?.get('area')).toBe('730600000');

    await user.click(screen.getByRole('button', { name: /^Period: / }));
    await user.click(await screen.findByRole('radio', { name: '7 days' }));
    await waitFor(() => expect(asked.at(-1)?.get('from')).toBe('2026-10-25'));

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        period: '30d',
        shoppers: 'all',
      }),
    );
    expect(router.state.location.search.area).toBeUndefined();
  }, 20000);

  it('checks a custom range before sending it', async () => {
    signIn();
    mockAnalytics();
    const { router } = renderApp('/analytics');
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Philippines, by region' });
    await user.click(screen.getByRole('button', { name: /^Period: / }));
    await user.click(
      await screen.findByRole('button', { name: /Custom range/ }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Custom range' });
    const [from, to] = within(dialog).getAllByDisplayValue(/2026-/);
    await user.clear(from!);
    await user.type(from!, '2026-10-15');
    await user.clear(to!);
    await user.type(to!, '2026-10-03');
    expect(within(dialog).getByRole('alert').textContent).toBe(
      'The end date must be on or after the start date.',
    );
    expect(
      (
        within(dialog).getByRole('button', {
          name: 'Show range',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await user.clear(to!);
    await user.type(to!, '2026-10-20');
    await user.click(
      within(dialog).getByRole('button', { name: 'Show range' }),
    );
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        period: 'custom',
        from: '2026-10-15',
        to: '2026-10-20',
      }),
    );
  }, 15000);
});

describe('the tabs', () => {
  it('keeps the filters across tabs and keeps four kinds of money apart', async () => {
    signIn();
    mockAnalytics();
    const { router } = renderApp('/analytics?level=region&area=700000000');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: 'Revenue' }));
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        tab: 'revenue',
        area: '700000000',
      }),
    );
    const receipts = await screen.findByRole('region', {
      name: 'Whose money it is',
    });
    for (const amount of ['₱21,400', '₱48,210', '₱312,640', '₱9,250'])
      expect(within(receipts).getByText(amount)).toBeTruthy();
    expect(
      within(receipts).getByRole('link', { name: /3 shoppers late/ }),
    ).toBeTruthy();
    // Pasko Promo isn't offered and sold nothing: it hangs greyed.
    expect(screen.getByLabelText('Pasko Promo, not offered')).toBeTruthy();
  });

  it('draws the funnel and the busiest weekday, and the previous period on compare', async () => {
    signIn();
    mockAnalytics();
    renderApp('/analytics?tab=bookings&compare=true');
    const funnel = await screen.findByRole('img', {
      name: /Requested 1284, answered 1246/,
    });
    expect(funnel.textContent).toContain(
      '38 not answered: 29 expired, 9 still waiting',
    );
    expect(screen.getByText(/Saturday carries/)).toBeTruthy();
    expect(
      screen.getByText('237 more bookings on the period before'),
    ).toBeTruthy();
  });

  it('reads ratings by score with the visible-only average', async () => {
    signIn();
    mockAnalytics();
    renderApp('/analytics?tab=stores&view=ratings');
    expect(
      await screen.findByRole('img', { name: /Ratings by score: 5 stars 434/ }),
    ).toBeTruthy();
    expect(screen.getAllByText('4.6').length).toBeGreaterThan(0);
    expect(screen.getByText(/hidden from shoppers/).textContent).toBe(
      '612 ratings, 9 hidden from shoppers',
    );
    expect(
      screen.getByRole('link', { name: /Bebot's Mini Mart/ }),
    ).toBeTruthy();
  });

  it('shows parcel space and stores by stage', async () => {
    signIn();
    mockAnalytics();
    renderApp('/analytics?tab=stores');
    expect(
      await screen.findByRole('img', { name: '13 held, 2 reserved, 15 free' }),
    ).toBeTruthy();
    expect(screen.getByText('Applications waiting')).toBeTruthy();
    expect(screen.getByTitle('Tindahan ni Rosa: 90% in use')).toBeTruthy();
  });
});

describe('the record tables', () => {
  it('opens failed checkouts from Overview, sorts and searches through the URL, and exports', async () => {
    signIn();
    mockAnalytics();
    const asked = capture('/admin/credit-purchases');
    server.use(
      http.get(url('/admin/credit-purchases'), () =>
        HttpResponse.json(
          page([
            {
              id: 3312,
              plan_code: 'sakto',
              plan_name: 'Sakto',
              parcel_credits: 20,
              amount: '180.00',
              currency: 'PHP',
              status: 'failed',
              store: { id: 15, name: "Bebot's Mini Mart" },
              payment: null,
              created_at: '2026-10-31T00:15:00+00:00',
              submitted_at: null,
              confirmed_at: null,
              rejected_at: null,
              rejection_reason: null,
            },
          ]),
        ),
      ),
      http.get(
        url('/admin/credit-purchases/export'),
        () =>
          new HttpResponse(new Blob(['xlsx']), {
            headers: {
              'Content-Type':
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            },
          }),
      ),
    );
    const createObjectURL = vi.fn(() => 'blob:x');
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const { router } = renderApp('/analytics?tab=revenue&table=failed');
    const user = userEvent.setup();
    expect(
      await screen.findByRole('cell', { name: /Purchase #3312/ }),
    ).toBeTruthy();
    expect(asked[0]?.get('status')).toBe('failed');

    await user.click(screen.getByRole('button', { name: /Amount/ }));
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ sort: 'amount' }),
    );
    await waitFor(() => expect(asked.at(-1)?.get('sort')).toBe('amount'));

    await user.click(screen.getByRole('button', { name: 'Export' }));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
  });

  it('links the attention items to their tables', async () => {
    signIn();
    renderApp('/');
    const link = await screen.findByRole(
      'link',
      {
        name: '3 credit checkouts failed',
      },
      { timeout: 5000 },
    );
    expect(link.getAttribute('href')).toBe(
      '/analytics?tab=revenue&table=failed',
    );
  });
});

describe('Export this view', () => {
  it('opens the print page with the view and its title, or downloads the tables', async () => {
    signIn();
    mockAnalytics();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    server.use(
      http.get(
        url('/admin/analytics/export'),
        () => new HttpResponse(new Blob(['xlsx'])),
      ),
    );
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    renderApp('/analytics?level=region&area=700000000');
    const user = userEvent.setup();
    await screen.findByRole('heading', {
      name: 'Central Visayas, by province',
    });
    await user.click(screen.getByRole('button', { name: 'Export this view' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Export this view',
    });
    await user.click(
      within(dialog).getByRole('button', { name: 'Open the PDF' }),
    );
    const href = String(open.mock.calls[0]?.[0]);
    expect(href).toContain('/print/analytics?');
    expect(href).toContain('area=700000000');
    expect(new URL(href, 'http://x').searchParams.get('title')).toBe(
      'Central Visayas, 2 Oct to 31 Oct',
    );

    await user.click(screen.getByRole('button', { name: 'Export this view' }));
    const again = await screen.findByRole('dialog', {
      name: 'Export this view',
    });
    await user.click(
      within(again).getByRole('radio', { name: 'Excel tables' }),
    );
    await user.click(
      within(again).getByRole('button', { name: 'Download Excel' }),
    );
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
  });

  it('prints the view once its figures have loaded', async () => {
    signIn();
    mockAnalytics();
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    renderApp('/print/analytics?tab=bookings&title=October%20bookings');
    expect(
      await screen.findByRole('heading', { name: 'October bookings' }),
    ).toBeTruthy();
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1), {
      timeout: 5000,
    });
  });
});

describe('barangay map helpers', () => {
  it('fans dots on one spot onto a ring and leaves lone dots alone', () => {
    const at = fanOut(
      [
        [100, 100],
        [100, 100],
        [102, 101],
        [300, 300],
      ],
      13,
      9,
      14,
    );
    const ring = at.slice(0, 3);
    expect(new Set(ring.map((p) => p.join())).size).toBe(3);
    for (const [x, y] of ring)
      expect(Math.hypot(x - 100, y - 100)).toBeCloseTo(9, 5);
    expect(at[3]).toEqual([300, 300]);
  });

  it('keeps the street stop at least about 380 m tall, even for one store', () => {
    const [, , w, h] = streetBox([[121.1, -10.27, 0, 0]]);
    expect(h).toBeCloseTo(0.0034, 6);
    expect(w).toBeGreaterThan(0);
  });

  it('keeps a hand-zoomed city view inside the city and no deeper than its limit', () => {
    const city: Box = [0, 0, 100, 50];
    // Zooming out past the city stops at the city.
    expect(clampView(city, zoomAbout(city, 3, 10, 10))).toEqual(city);
    // Zooming in keeps the city's shape, stops at MAX_ZOOM, and the point under the cursor stays put.
    const deep = clampView(city, zoomAbout(city, 0.01, 50, 25));
    expect(deep[3]).toBeCloseTo(50 / MAX_ZOOM, 9);
    expect(deep[2] / deep[3]).toBeCloseTo(2, 9);
    const half = zoomAbout(city, 0.5, 50, 25);
    expect(clampView(city, half)).toEqual([25, 12.5, 50, 25]);
    // Panning past an edge holds the view at that edge.
    expect(clampView(city, [-30, 40, 50, 25])).toEqual([0, 25, 50, 25]);
  });

  it('flies the drill camera about the point both framings share', () => {
    const near = (a: Box, b: Box) =>
      a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 9));
    const from: Box = [0, 0, 100, 50];
    const to: Box = [60, 20, 10, 5];
    near(flyBox(from, to, 0), from);
    near(flyBox(from, to, 1), to);
    // Halfway, the shared point sits where it sat in both framings, and the zoom is halfway in log terms.
    const mid = flyBox(from, to, 0.5);
    const p = (to[0] * from[2] - from[0] * to[2]) / (from[2] - to[2]);
    expect((p - mid[0]) / mid[2]).toBeCloseTo(p / from[2], 9);
    expect(mid[2]).toBeCloseTo(Math.sqrt(100 * 10), 9);
    // Same-sized framings just pan.
    near(flyBox([0, 0, 10, 10], [20, 4, 10, 10], 0.5), [10, 2, 10, 10]);
  });
});
