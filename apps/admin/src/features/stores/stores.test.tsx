import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderApp, signIn } from '@/test/render';
import { busyAttention, server, url } from '@/test/server';

import type { LedgerEntry, Store } from './api';

const store = (
  id: number,
  name: string,
  extra: Partial<Store> = {},
): Store => ({
  id,
  name,
  address: '88 Salinas Drive',
  barangay: 'Lahug',
  city: 'Cebu City',
  application_status: 'approved',
  listing_status: 'active',
  owner: {
    id: id + 100,
    name: 'Jomar Mercado',
    email: 'jomar.m@gmail.com',
    mobile_number: '+639175550142',
    is_active: true,
  },
  capacity: { maximum: 15, reserved: 2, held: 12 },
  credits: { balance: 16, reserved: 2, available: 14 },
  bookings_count: 188,
  ratings_count: 31,
  ratings_avg: 4.6,
  created_at: '2026-08-03T00:00:00+00:00',
  reviewed_at: '2026-08-03T00:00:00+00:00',
  status_history: [],
  ...extra,
});

const jm = () => store(1, 'JM Sari-Sari');
const low = () =>
  store(2, "Bebot's Mini Mart", {
    credits: { balance: 3, reserved: 0, available: 3 },
    capacity: { maximum: 10, reserved: 0, held: 2 },
  });
const off = () =>
  store(3, 'Dodong Variety', {
    listing_status: 'inactive',
    capacity: { maximum: 10, reserved: 0, held: 0 },
    status_history: [
      {
        type: 'listing',
        from: 'active',
        to: 'inactive',
        reason: 'Owner stopped answering requests for 3 weeks.',
        occurred_at: '2026-10-12T02:00:00+00:00',
        actor: { id: 7, name: 'Liza Manalo' },
      },
    ],
  });

const ledgerRow = (id: number, extra: Partial<LedgerEntry>): LedgerEntry => ({
  id,
  entry_type: 'parcel_debit',
  delta: -1,
  occurred_at: '2026-10-30T10:12:00+00:00',
  booking_id: 20411,
  purchase: null,
  actor: null,
  why: null,
  reason: null,
  policy_version: null,
  ...extra,
});

const page = (items: unknown[]) => ({
  data: items,
  links: { first: null, last: null, prev: null, next: null },
  meta: {
    current_page: 1,
    from: 1,
    last_page: 1,
    links: [],
    path: '',
    per_page: 15,
    to: items.length,
    total: items.length,
  },
});

type Sent = { path: string; key: string | null; body: unknown };

function mockApi(db: Store[]) {
  const sent: Sent[] = [];
  const queries: URLSearchParams[] = [];
  const ledger: LedgerEntry[] = [
    ledgerRow(2, {}),
    ledgerRow(1, {
      entry_type: 'welcome_credit',
      delta: 5,
      booking_id: null,
      policy_version: 6,
    }),
  ];
  const find = (id: unknown) => db.find((s) => s.id === Number(id))!;
  const record = async (request: Request) => {
    const body = await request.json();
    sent.push({
      path: new URL(request.url).pathname,
      key: request.headers.get('Idempotency-Key'),
      body,
    });
    return body as Record<string, unknown>;
  };
  server.use(
    http.get(url('/admin/stores'), ({ request }) => {
      const query = new URL(request.url).searchParams;
      queries.push(query);
      const filter = query.get('filter');
      const rows = db.filter((s) =>
        filter === 'listed'
          ? s.listing_status === 'active'
          : filter === 'not_listed'
            ? s.listing_status !== 'active'
            : filter === 'low_credit'
              ? s.credits.available <= 5 && s.listing_status === 'active'
              : true,
      );
      return HttpResponse.json(page(rows));
    }),
    http.get(url('/admin/stores/counts'), () =>
      HttpResponse.json({
        data: {
          all: 97,
          listed: 86,
          not_listed: 11,
          low_credit: 9,
          near_full: 6,
        },
      }),
    ),
    http.get(url('/admin/stores/cities'), () =>
      HttpResponse.json({ data: ['Cebu City', 'Mandaue City'] }),
    ),
    http.get(url('/admin/stores/export'), ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return new HttpResponse(new Blob(['xlsx']), {
        headers: { 'Content-Type': 'application/octet-stream' },
      });
    }),
    http.get(url('/admin/stores/:id'), ({ params }) =>
      HttpResponse.json({ data: find(params.id) }),
    ),
    http.get(url('/admin/stores/:id/analytics'), () =>
      HttpResponse.json({
        data: {
          range: { from: '2026-10-02', to: '2026-10-31' },
          bookings: {
            total: 188,
            previous_total: 172,
            by_type: { walk_in: 76, pre_scheduled: 62, on_demand: 50 },
            by_status: { completed: 154, declined: 9 },
            by_day: { '2026-10-20': 8 },
          },
          store_fees: { total: '5640.00', by_day: { '2026-10-20': '240.00' } },
          credits: {
            purchase_credit: 40,
            welcome_credit: 5,
            parcel_debit: -31,
          },
        },
      }),
    ),
    http.get(url('/admin/stores/:id/credit-ledger'), () =>
      HttpResponse.json({
        ...page(ledger),
        meta: { ...page(ledger).meta, per_page: 8 },
      }),
    ),
    http.get(url('/admin/bookings'), () => HttpResponse.json(page([]))),
    http.post(
      url('/admin/stores/:id/deactivate'),
      async ({ request, params }) => {
        await record(request);
        const fresh = { ...find(params.id), listing_status: 'inactive' };
        db.splice(db.indexOf(find(params.id)), 1, fresh);
        return HttpResponse.json({ data: fresh });
      },
    ),
    http.post(url('/admin/stores/:id/reactivate'), async ({ request }) => {
      await record(request);
      return HttpResponse.json(
        {
          message: 'Only an approved store can be activated.',
          errors: { domain: ['STORE_LISTING_NOT_ACTIVATABLE'] },
        },
        { status: 409 },
      );
    }),
    http.post(
      url('/admin/stores/:id/credit-adjustments'),
      async ({ request, params }) => {
        const body = await record(request);
        if (String(body.reason).length < 5)
          return HttpResponse.json(
            {
              message: 'The reason must be at least 5 characters.',
              errors: {
                reason: ['The reason field must be at least 5 characters.'],
              },
            },
            { status: 422 },
          );
        const before = find(params.id);
        const credits = Number(body.credits);
        const fresh = {
          ...before,
          credits: {
            ...before.credits,
            balance: before.credits.balance + credits,
            available: before.credits.available + credits,
          },
        };
        db.splice(db.indexOf(before), 1, fresh);
        ledger.unshift(
          ledgerRow(3, {
            entry_type: 'adjustment_credit',
            delta: credits,
            booking_id: null,
            why: String(body.why),
            reason: String(body.reason),
            actor: { id: 7, name: 'Liza Manalo' },
          }),
        );
        return HttpResponse.json({ data: fresh });
      },
    ),
    http.patch(url('/admin/stores/:id'), async ({ request, params }) => {
      const body = await record(request);
      const fresh = { ...find(params.id), name: String(body.name) };
      db.splice(db.indexOf(find(params.id)), 1, fresh);
      return HttpResponse.json({ data: fresh });
    }),
  );
  return { sent, queries };
}

async function openList(db: Store[], path = '/stores') {
  signIn();
  const api = mockApi(db);
  const view = renderApp(path);
  await screen.findByRole(
    'heading',
    { name: 'Stores', level: 1 },
    { timeout: 5000 },
  );
  return { ...api, ...view };
}

async function openStore(db: Store[], id: number) {
  signIn();
  const api = mockApi(db);
  const view = renderApp(`/stores/${id}`);
  await screen.findByRole(
    'heading',
    { name: db.find((s) => s.id === id)!.name, level: 1 },
    { timeout: 5000 },
  );
  return { ...api, ...view };
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:sheet');
  URL.revokeObjectURL = vi.fn();
});

describe('the stores list', () => {
  it('shows each store with its listing tag, low credits and the counts on the tarp', async () => {
    await openList([jm(), low(), off()]);
    expect(
      await screen.findByText('9 low on credits, 6 above 90% full'),
    ).toBeTruthy();
    const rows = await screen.findAllByRole('row');
    const dodong = rows.find((r) => r.textContent?.includes('Dodong Variety'))!;
    expect(dodong.className).toContain('off');
    expect(within(dodong).getByText('Not listed')).toBeTruthy();
    const bebot = rows.find((r) => r.textContent?.includes("Bebot's"))!;
    expect(within(bebot).getByText('3 left')).toBeTruthy();
    expect(
      screen.getByRole('img', {
        name: /Dodong Variety, store front illustration, not listed/,
      }),
    ).toBeTruthy();
  });

  it('narrows the list from a filter tile and keeps it in the URL', async () => {
    const user = userEvent.setup();
    const { router, queries } = await openList([jm(), low(), off()]);
    await user.click(screen.getByRole('button', { name: /Low on credits/ }));
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        filter: 'low_credit',
      }),
    );
    await waitFor(() =>
      expect(queries.at(-1)?.get('filter')).toBe('low_credit'),
    );
    await waitFor(() => expect(screen.queryByText('JM Sari-Sari')).toBeNull());
    expect(
      screen
        .getByRole('button', { name: /Low on credits/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('shows the same stores as storefront cards', async () => {
    const user = userEvent.setup();
    await openList([jm(), low()]);
    await user.click(screen.getByRole('radio', { name: 'Cards' }));
    const card = await screen.findByRole('link', { name: /JM Sari-Sari/ });
    expect(card.className).toContain('scard');
  });

  it('says what an empty filter means and offers every store again', async () => {
    const user = userEvent.setup();
    const { router } = await openList([jm()], '/stores?filter=not_listed');
    expect(
      await screen.findByText('Every approved store is listed.'),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show all stores' }));
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ filter: 'all' }),
    );
  });

  it('offers Retry when the list fails', async () => {
    const user = userEvent.setup();
    let fail = true;
    await openList([jm()]);
    server.use(
      http.get(url('/admin/stores'), () =>
        fail
          ? HttpResponse.json({ message: 'Server error.' }, { status: 500 })
          : HttpResponse.json(page([jm()])),
      ),
    );
    await user.click(screen.getByRole('button', { name: /Above 90% full/ }));
    expect(
      await screen.findByText("The stores didn't load", {}, { timeout: 5000 }),
    ).toBeTruthy();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('JM Sari-Sari')).toBeTruthy();
  });

  it('exports only the picked stores', async () => {
    const user = userEvent.setup();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    const { queries } = await openList([jm(), low(), off()]);
    await user.click(
      await screen.findByRole('checkbox', { name: 'Select JM Sari-Sari' }),
    );
    await user.click(
      screen.getByRole('checkbox', { name: 'Select Dodong Variety' }),
    );
    const bar = screen.getByRole('region', { name: 'Picked rows' });
    expect(bar.textContent).toContain('2 stores selected');
    await user.click(
      within(bar).getByRole('button', { name: 'Export selected' }),
    );
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(queries.at(-1)?.get('ids')).toBe('1,3');
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('stores-selected-2026-10-31.xlsx');
  });
});

describe('a store page', () => {
  it('shows credits, space, bookings and rating, and the ledger in words', async () => {
    await openStore([jm()], 1);
    expect(
      screen.getByText(
        '14 credits free, 14 of 15 parcel spaces taken. Lahug, Cebu City.',
      ),
    ).toBeTruthy();
    expect(await screen.findByText('82% completed, 9 declined')).toBeTruthy();
    expect(
      await screen.findByText('Parcel received, Booking #20411'),
    ).toBeTruthy();
    expect(screen.getByText('Pricing policy v6')).toBeTruthy();
    expect(screen.getByText('₱5,640')).toBeTruthy();
  });

  it('takes a store off the map with a reason and one kept key', async () => {
    const user = userEvent.setup();
    const { sent } = await openStore([jm()], 1);
    await user.click(screen.getByRole('button', { name: 'Take off the map' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText('12 parcels are held here and 2 are reserved'),
    ).toBeTruthy();
    const confirm = within(dialog).getByRole('button', {
      name: 'Take off the map',
    });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    await user.type(
      within(dialog).getByLabelText(/Reason/),
      'Owner asked to pause.',
    );
    await user.click(confirm);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent[0]!.body).toEqual({ reason: 'Owner asked to pause.' });
    expect(
      await screen.findByText('JM Sari-Sari is off the map.'),
    ).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: 'List again' }),
    ).toBeTruthy();
  });

  it('explains why an inactive application cannot be listed again', async () => {
    const user = userEvent.setup();
    await openStore([off()], 3);
    expect(
      screen.getByText(/Taken off the map on 12 Oct 2026 by Liza Manalo/),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'List again' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Reason/), 'Owner is back.');
    await user.click(
      within(dialog).getByRole('button', { name: 'List again' }),
    );
    expect(
      await screen.findByRole('heading', {
        name: "This store can't be listed",
      }),
    ).toBeTruthy();
  });

  it('adds credits: field errors first, then the new balance, a toast and the highlighted ledger row', async () => {
    const user = userEvent.setup();
    const { sent } = await openStore([jm()], 1);
    await user.click(screen.getByRole('button', { name: 'Add credits' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Credits to add'), '0');
    await user.click(
      within(dialog).getByRole('button', { name: 'Add credits' }),
    );
    expect(
      await within(dialog).findByText('Add between 1 and 500 credits.'),
    ).toBeTruthy();
    expect(
      within(dialog).getByText('The reason must be at least 5 characters.'),
    ).toBeTruthy();
    expect(sent).toHaveLength(0);

    await user.clear(within(dialog).getByLabelText('Credits to add'));
    await user.type(within(dialog).getByLabelText('Credits to add'), '20');
    await user.click(
      within(dialog).getByRole('radio', { name: 'Fix a mistake' }),
    );
    await user.type(
      within(dialog).getByLabelText(/Reason/),
      'Two parcels were charged twice.',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Add 20 credits' }),
    );

    expect(
      await screen.findByText(
        '20 credits added. JM Sari-Sari now has 34 free.',
      ),
    ).toBeTruthy();
    expect(sent[0]!.body).toEqual({
      credits: 20,
      why: 'fix_mistake',
      reason: 'Two parcels were charged twice.',
    });
    const row = (
      await screen.findByText('Added by Liza Manalo: fixing a mistake')
    ).closest('tr')!;
    expect(row.className).toContain('new');
  });

  it('saves the store profile from the side sheet', async () => {
    const user = userEvent.setup();
    const { sent } = await openStore([jm()], 1);
    await user.click(screen.getByRole('button', { name: 'Edit store' }));
    const sheet = await screen.findByRole('dialog');
    const name = within(sheet).getByLabelText('Store name');
    await user.clear(name);
    await user.type(name, 'JM Sari-Sari Lahug');
    await user.type(
      within(sheet).getByLabelText(/Reason/),
      'Owner asked by phone.',
    );
    await user.click(
      within(sheet).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      await screen.findByText(
        'Store profile saved. The change is in the audit log.',
      ),
    ).toBeTruthy();
    expect(sent[0]).toMatchObject({
      path: '/api/v1/admin/stores/1',
      body: { name: 'JM Sari-Sari Lahug', city: 'Cebu City' },
    });
    expect(
      await screen.findByRole('heading', {
        name: 'JM Sari-Sari Lahug',
        level: 1,
      }),
    ).toBeTruthy();
  });
});

it('opens the low-credit stores from Overview', async () => {
  const user = userEvent.setup();
  server.use(
    http.get(url('/admin/attention'), () =>
      HttpResponse.json({ data: busyAttention }),
    ),
  );
  signIn();
  mockApi([low()]);
  const { router } = renderApp('/?attention=all');
  await user.click(
    await screen.findByRole(
      'link',
      { name: '9 stores low on credits' },
      { timeout: 8000 },
    ),
  );
  await waitFor(() => expect(router.state.location.pathname).toBe('/stores'));
  expect(router.state.location.search).toMatchObject({ filter: 'low_credit' });
}, 15_000);
