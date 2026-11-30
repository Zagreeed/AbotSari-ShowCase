import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { useDensity } from '@/lib/density';
import { renderApp, signIn } from '@/test/render';
import { server, url } from '@/test/server';

import type { Account } from './api';

const account = (
  id: number,
  first: string,
  last: string,
  extra: Partial<Account> = {},
): Account => ({
  id,
  name: `${first} ${last}`,
  first_name: first,
  last_name: last,
  email: `${first.toLowerCase()}@gmail.com`,
  mobile_number: '+639185550177',
  role: 'shopper',
  is_active: true,
  email_verified: true,
  deactivated_at: null,
  created_at: '2026-09-02T00:00:00+00:00',
  bookings_count: 14,
  cod_overdue: null,
  ...extra,
});

const mia = () =>
  account(1, 'Mia', 'Reyes', {
    status_history: [],
    profile_edits: [],
    activity: {
      bookings: 14,
      completed: 12,
      ratings_left: 9,
      by_type: { walk_in: 6, pre_scheduled: 5, on_demand: 3 },
      money_owed: {
        amount: '650.00',
        due_at: '2026-11-03T01:42:00+00:00',
        overdue: false,
        store: { id: 5, name: 'JM Sari-Sari' },
      },
      top_stores: [{ id: 5, name: 'JM Sari-Sari', bookings: 8 }],
    },
  });
const ella = () =>
  account(2, 'Ella', 'Sison', {
    cod_overdue: { amount: '800.00', since: '2026-10-28T01:42:00+00:00' },
  });
const kevin = () => account(3, 'Kevin', 'Ong', { email_verified: false });
const zed = () => account(4, 'Zed', 'Gone', { is_active: false });

const page = (items: unknown[]) => ({
  data: items,
  links: { first: null, last: null, prev: null, next: null },
  meta: {
    current_page: 1,
    from: 1,
    last_page: 1,
    links: [],
    path: '',
    per_page: 20,
    to: items.length,
    total: items.length,
  },
});

function mockApi(db: Account[]) {
  const sent: { path: string; key: string | null; body: unknown }[] = [];
  const queries: URLSearchParams[] = [];
  let blocked = false;
  const find = (id: unknown) => db.find((a) => a.id === Number(id))!;
  server.use(
    http.get(url('/admin/accounts'), ({ request }) => {
      const query = new URL(request.url).searchParams;
      queries.push(query);
      const filter = query.get('filter');
      return HttpResponse.json(
        page(
          db.filter((a) =>
            filter === 'cod_overdue'
              ? a.cod_overdue
              : filter === 'deactivated'
                ? !a.is_active
                : true,
          ),
        ),
      );
    }),
    http.get(url('/admin/accounts/counts'), () =>
      HttpResponse.json({
        data: {
          all: 4398,
          active: 4352,
          not_verified: 39,
          deactivated: 7,
          cod_overdue: { count: 2, amount: '1300.00' },
        },
      }),
    ),
    http.get(url('/admin/accounts/:id'), ({ params }) =>
      HttpResponse.json({ data: find(params.id) }),
    ),
    http.get(url('/admin/bookings'), () => HttpResponse.json(page([]))),
    http.post(
      url('/admin/accounts/:id/deactivate'),
      async ({ request, params }) => {
        sent.push({
          path: new URL(request.url).pathname,
          key: request.headers.get('Idempotency-Key'),
          body: await request.json(),
        });
        if (blocked)
          return HttpResponse.json(
            {
              message:
                'This account has active operational or payment obligations.',
              errors: {
                domain: ['ACCOUNT_HAS_ACTIVE_OBLIGATIONS'],
                reasons: ['non_terminal_bookings', 'deferred_cod'],
              },
            },
            { status: 409 },
          );
        const fresh = { ...find(params.id), is_active: false };
        db.splice(db.indexOf(find(params.id)), 1, fresh);
        return HttpResponse.json({ data: fresh });
      },
    ),
    http.patch(url('/admin/accounts/:id'), async ({ request, params }) => {
      const body = (await request.json()) as Record<string, string>;
      sent.push({
        path: new URL(request.url).pathname,
        key: request.headers.get('Idempotency-Key'),
        body,
      });
      const fresh = {
        ...find(params.id),
        last_name: body.last_name!,
        name: `${body.first_name} ${body.last_name}`,
      };
      db.splice(db.indexOf(find(params.id)), 1, fresh);
      return HttpResponse.json({ data: fresh });
    }),
  );
  return { sent, queries, block: () => (blocked = true) };
}

async function openList(db: Account[], path = '/shoppers') {
  signIn();
  const api = mockApi(db);
  const view = renderApp(path);
  await screen.findByRole(
    'heading',
    { name: 'Online Shoppers', level: 1 },
    { timeout: 5000 },
  );
  return { ...api, ...view };
}

async function openAccount(db: Account[], id: number) {
  signIn();
  const api = mockApi(db);
  const view = renderApp(`/shoppers/${id}`);
  await screen.findByRole(
    'heading',
    { name: db.find((a) => a.id === id)!.name, level: 1 },
    { timeout: 5000 },
  );
  return { ...api, ...view };
}

describe('the shopper roster', () => {
  it('lists shoppers with verification as text, deactivated rows dimmed, and only shoppers asked for', async () => {
    const { queries } = await openList([mia(), kevin(), zed()]);
    expect(
      await screen.findByText('39 accounts not verified yet'),
    ).toBeTruthy();
    expect(queries[0]!.get('role')).toBe('shopper');
    const rows = await screen.findAllByRole('row');
    expect(
      rows.find((r) => r.textContent?.includes('Zed Gone'))!.className,
    ).toContain('off');
    expect(screen.getByText('Not verified:')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Mia Reyes' })).toBeTruthy();
  });

  it('narrows to overdue Deferred COD with the amount on the tarp, in the notice and on the row', async () => {
    const user = userEvent.setup();
    const { router } = await openList([mia(), ella()]);
    await user.click(
      screen.getByRole('button', { name: /Deferred COD overdue/ }),
    );
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        filter: 'cod_overdue',
      }),
    );
    expect(
      await screen.findByText('₱1,300 Deferred COD overdue across 2 shoppers'),
    ).toBeTruthy();
    expect(
      await screen.findByText(/Ella Sison owes ₱800, 3 days late/),
    ).toBeTruthy();
    expect(screen.getByText('₱800 overdue · 3 days late')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Mia Reyes')).toBeNull());
  });

  it('remembers the row density', async () => {
    const user = userEvent.setup();
    await openList([mia()]);
    const table = await screen.findByRole('table');
    expect(table.className).toContain('compact');
    await user.click(screen.getByRole('radio', { name: 'Comfortable' }));
    expect(useDensity.getState().density).toBe('comfortable');
    expect(table.className).not.toContain('compact');
    useDensity.setState({ density: 'compact' });
  });
});

describe('a shopper page', () => {
  it('shows bookings, what is owed and the stores they use', async () => {
    await openAccount([mia()], 1);
    expect(
      screen.getByText('14 bookings since 2 Sep 2026. Email verified.'),
    ).toBeTruthy();
    expect(screen.getByText('₱650')).toBeTruthy();
    expect(screen.getByText('In 3 days')).toBeTruthy();
    expect(
      screen.getAllByRole('link', { name: 'JM Sari-Sari' }).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('0918 555 0177')).toBeTruthy();
  });

  it('says what blocks a deactivation instead of deactivating', async () => {
    const user = userEvent.setup();
    const { sent, block } = await openAccount([mia()], 1);
    block();
    await user.click(
      screen.getByRole('button', { name: 'Deactivate account' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(/Reason/),
      'Repeated no-shows.',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Deactivate' }),
    );
    expect(
      await screen.findByRole('heading', {
        name: "Can't deactivate this account",
      }),
    ).toBeTruthy();
    expect(screen.getByText('a booking that is still open')).toBeTruthy();
    expect(
      screen.getByText('a Deferred COD repayment still owed'),
    ).toBeTruthy();
    expect(sent[0]!.key).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('deactivates and offers Reactivate after', async () => {
    const user = userEvent.setup();
    await openAccount([mia()], 1);
    await user.click(
      screen.getByRole('button', { name: 'Deactivate account' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(/Reason/),
      'Repeated no-shows.',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Deactivate' }),
    );
    expect(
      await screen.findByText(
        'Mia Reyes is deactivated and signed out everywhere.',
      ),
    ).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: 'Reactivate account' }),
    ).toBeTruthy();
  });

  it('edits the name and mobile, never the email, and says the shopper was emailed', async () => {
    const user = userEvent.setup();
    const { sent } = await openAccount([mia()], 1);
    await user.click(screen.getByRole('button', { name: 'Edit profile' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).queryByLabelText('Email')).toBeNull();
    const last = within(sheet).getByLabelText('Last name');
    await user.clear(last);
    await user.type(last, 'Reyes-Tan');
    await user.type(
      within(sheet).getByLabelText(/Reason/),
      'Shopper emailed support.',
    );
    await user.click(
      within(sheet).getByRole('button', { name: 'Save changes' }),
    );
    expect(
      await screen.findByText(
        'Profile saved. Mia was emailed about the change.',
      ),
    ).toBeTruthy();
    expect(sent[0]!.body).toEqual({
      first_name: 'Mia',
      last_name: 'Reyes-Tan',
      mobile_number: '09185550177',
      reason: 'Shopper emailed support.',
    });
  });
});
