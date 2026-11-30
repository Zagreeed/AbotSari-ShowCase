import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

import type { AttentionData } from '@/features/overview/queries';

import cebuCityTopo from '../../public/geo/municities/730600000.topo.json?raw';
import cebuCityMedTopo from '../../public/geo/municities-med/730600000.topo.json?raw';
import cebuTopo from '../../public/geo/provdists/702200000.topo.json?raw';
import centralVisayasTopo from '../../public/geo/regions/700000000.topo.json?raw';
import regionTopo from '../../public/geo/regions.topo.json?raw';
import inayawanStreets from '../../public/geo/streets/730600032.json?raw';

export const API = 'http://api.test/api/v1';
export const url = (path: string) => `${API}${path}`;

/** Answers shaped by contracts/openapi.json; each test overrides what it needs with server.use(). */
export const admin = {
  id: 7,
  name: 'Liza Manalo',
  first_name: 'Liza',
  last_name: 'Manalo',
  email: 'liza@abotsari.ph',
  email_verified_at: '2026-10-01T00:00:00+00:00',
  email_verified: true,
  mobile_number: null,
  role: 'administrator',
  is_active: true,
  administrator_profile: { id: 3, mfa_required: true },
};

export const calmAttention: AttentionData = {
  checked_at: '2026-10-31T01:42:00+00:00',
  alerts: { errors: 0, warnings: 0 },
  applications_waiting: { count: 0, oldest_submitted_at: null },
  deferred_cod_overdue: { count: 0, amount: '0.00' },
  failed_checkouts: { count: 0 },
  low_credit_stores: { count: 0 },
  near_full_stores: { count: 0 },
  unanswered_on_demand: { count: 0 },
  expiring_documents: { count: 0 },
  system: {
    scheduler: { last_seen_at: '2026-10-31T01:41:00+00:00', stale: false },
    queue: { last_seen_at: '2026-10-31T01:41:00+00:00', stale: false },
    failed_jobs_24h: 0,
    push: { sent: 49, failed: 1, delivery_rate: 0.98 },
  },
};

export const busyAttention: AttentionData = {
  ...calmAttention,
  alerts: { errors: 2, warnings: 1 },
  applications_waiting: {
    count: 4,
    oldest_submitted_at: '2026-10-29T00:00:00+00:00',
  },
  deferred_cod_overdue: { count: 2, amount: '1300.00' },
  failed_checkouts: { count: 3 },
  low_credit_stores: { count: 9 },
  near_full_stores: { count: 6 },
  unanswered_on_demand: { count: 29 },
  expiring_documents: { count: 2 },
  system: {
    ...calmAttention.system,
    scheduler: { last_seen_at: null, stale: true },
    failed_jobs_24h: 2,
  },
};

const range = (request: Request) => {
  const query = new URL(request.url).searchParams;
  return { from: query.get('from') ?? '', to: query.get('to') ?? '' };
};

export const handlers = [
  http.get(url('/admin/me'), () => HttpResponse.json({ data: admin })),
  http.post(url('/admin/auth/logout'), () =>
    HttpResponse.json({ message: 'Administrator session ended.' }),
  ),
  http.get(url('/admin/attention'), () =>
    HttpResponse.json({ data: busyAttention }),
  ),
  http.get(url('/admin/analytics/overview'), ({ request }) =>
    HttpResponse.json({
      data: {
        range: range(request),
        accounts: 4500,
        active_accounts: 4480,
        shoppers: 4398,
        new_shoppers: 318,
        shoppers_by_day: { '2026-10-30': 12 },
        stores: 110,
        active_store_listings: 86,
        approved_stores: 97,
        listed_stores: 86,
        new_stores: 7,
        stores_by_day: { '2026-10-30': 1 },
        bookings: 1284,
        parcels: 1500,
        completed_bookings: 1100,
        claimed_parcels: 1200,
        expired_parcels: 20,
      },
    }),
  ),
  http.get(url('/admin/analytics/bookings'), ({ request }) => {
    const { from, to } = range(request);
    const current = to >= '2026-10-31';
    return HttpResponse.json({
      data: {
        range: { from, to },
        total: current ? 1284 : 1146,
        by_type: { walk_in: 514, pre_scheduled: 424, on_demand: 346 },
        by_status: { completed: 1100 },
        by_day: { '2026-10-30': 40, '2026-10-31': 22 },
      },
    });
  }),
  http.get(url('/admin/analytics/stores'), ({ request }) =>
    HttpResponse.json({
      data: {
        range: range(request),
        by_application_status: {},
        by_listing_status: {},
        capacity: { maximum: 0, reserved: 0, held: 0 },
        network_capacity: { maximum: 500, reserved: 85, held: 150 },
        near_full_stores: 6,
        busiest: [
          {
            id: 11,
            name: 'JM Sari-Sari',
            barangay: 'Lahug',
            city: 'Cebu City',
            bookings: 188,
          },
          {
            id: 12,
            name: 'Tindahan ni Rosa',
            barangay: 'Lahug',
            city: 'Cebu City',
            bookings: 142,
          },
        ],
        average_rating: 4.6,
      },
    }),
  ),
  http.get(url('/admin/analytics/money'), ({ request }) => {
    const { from, to } = range(request);
    const current = to >= '2026-10-31';
    return HttpResponse.json({
      data: {
        range: { from, to },
        currency: 'PHP',
        credit_sales: {
          total: current ? '21400.00' : '19100.00',
          purchases: 46,
          by_day: { '2026-10-24': '1480.00' },
        },
        store_fees: { total: '48210.00', bookings: 1100, by_day: {} },
      },
    });
  }),
  http.get(url('/admin/analytics/regions'), ({ request }) =>
    HttpResponse.json({
      data: {
        range: range(request),
        regions: [
          {
            code: '700000000',
            name: 'Central Visayas',
            stores: 63,
            listed_stores: 57,
            bookings: 910,
          },
          {
            code: '1300000000',
            name: 'National Capital Region',
            stores: 14,
            listed_stores: 12,
            bookings: 188,
          },
          {
            code: '100000000',
            name: 'Ilocos Region',
            stores: 0,
            listed_stores: 0,
            bookings: 0,
          },
        ],
        unplaced_stores: 1,
      },
    }),
  ),
  http.get(url('/admin/store-applications'), () =>
    HttpResponse.json({
      data: [
        {
          id: 31,
          name: 'Tindahan ni Rosa',
          submitted_at: '2026-10-29T00:00:00+00:00',
        },
        {
          id: 32,
          name: "Joy's Sari-Sari",
          submitted_at: '2026-10-30T00:00:00+00:00',
        },
      ],
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: 1,
        from: 1,
        last_page: 1,
        links: [],
        path: null,
        per_page: 4,
        to: 2,
        total: 4,
      },
    }),
  ),
  http.get(
    '*/geo/regions.topo.json',
    () =>
      new HttpResponse(regionTopo, {
        headers: { 'Content-Type': 'application/json' },
      }),
  ),
  // The drill files the tests walk: Central Visayas, Cebu, Cebu City, and Inayawan's street map.
  ...(
    [
      ['regions/700000000.topo', centralVisayasTopo],
      ['provdists/702200000.topo', cebuTopo],
      ['municities/730600000.topo', cebuCityTopo],
      ['municities-med/730600000.topo', cebuCityMedTopo],
      ['streets/730600032', inayawanStreets],
    ] as const
  ).map(([file, body]) =>
    http.get(
      `*/geo/${file}.json`,
      () =>
        new HttpResponse(body, {
          headers: { 'Content-Type': 'application/json' },
        }),
    ),
  ),
  // Only barangays with stores have a street file.
  http.get(
    '*/geo/streets/:code',
    () => new HttpResponse(null, { status: 404 }),
  ),
  // Analytics shows "Pin to report" on every chapter; nothing is pinned by default.
  http.get(url('/admin/report-pins'), () => HttpResponse.json({ data: [] })),
];

export const server = setupServer(...handlers);
