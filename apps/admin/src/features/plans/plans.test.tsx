import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { renderApp, signIn } from '@/test/render';
import { server, url } from '@/test/server';

import type { Plan, Policy } from './api';

const plan = (id: number, code: string, extra: Partial<Plan> = {}): Plan => ({
  id,
  code,
  name: code.charAt(0).toUpperCase() + code.slice(1),
  parcel_credits: 20,
  price: '180.00',
  currency: 'PHP',
  is_active: true,
  created_at: '2026-08-01T00:00:00+00:00',
  updated_at: '2026-08-01T00:00:00+00:00',
  ...extra,
});

const policy = (extra: Partial<Policy> = {}): Policy => ({
  version: 7,
  small_fee_min: '20.00',
  small_fee_max: '40.00',
  small_fee_default: '30.00',
  medium_fee_min: '30.00',
  medium_fee_max: '60.00',
  medium_fee_default: '45.00',
  conversion_rate_min: '1.00',
  conversion_rate_max: '3.00',
  conversion_rate_default: '2.00',
  deferred_premium_rate_min: '2.00',
  deferred_premium_rate_max: '6.00',
  deferred_premium_rate_default: '4.00',
  welcome_credits: 5,
  reason: 'Raise medium fee range for bulky parcels',
  actor_user_id: 7,
  actor_name: 'Liza Manalo',
  stores_adjusted: 23,
  created_at: '2026-10-30T09:10:00+00:00',
  ...extra,
});

const page = (
  items: unknown[],
  current = 1,
  last = 1,
  total = items.length,
) => ({
  data: items,
  links: { first: null, last: null, prev: null, next: null },
  meta: {
    current_page: current,
    from: 1,
    last_page: last,
    links: [],
    path: '',
    per_page: 15,
    to: items.length,
    total,
  },
});

type Sent = { method: string; path: string; key: string | null; body: unknown };

function mockApi(plans: Plan[]) {
  const sent: Sent[] = [];
  let current = policy();
  const record = async (request: Request) => {
    const body = await request.json().catch(() => null);
    sent.push({
      method: request.method,
      path: new URL(request.url).pathname,
      key: request.headers.get('Idempotency-Key'),
      body,
    });
    return body as Record<string, unknown>;
  };
  server.use(
    http.get(url('/admin/plans'), () => HttpResponse.json(page(plans))),
    http.get(url('/admin/analytics/money'), () =>
      HttpResponse.json({
        data: {
          credit_sales: {
            by_plan: [
              { code: 'suki', name: 'Suki', purchases: 52, total: '17680.00' },
            ],
          },
        },
      }),
    ),
    http.post(url('/admin/plans'), async ({ request }) => {
      const body = await record(request);
      if (body.code === 'suki')
        return HttpResponse.json(
          {
            message: 'A credit plan with this code already exists.',
            errors: { domain: ['CREDIT_PLAN_CODE_CONFLICT'] },
          },
          { status: 409 },
        );
      const made = plan(99, String(body.code), body as Partial<Plan>);
      plans.push(made);
      return HttpResponse.json({ data: made }, { status: 201 });
    }),
    http.patch(url('/admin/plans/:id'), async ({ request, params }) => {
      const body = await record(request);
      const found = plans.find((p) => p.id === Number(params.id))!;
      Object.assign(found, body, { price: Number(body.price).toFixed(2) });
      return HttpResponse.json({ data: found });
    }),
    http.post(
      url('/admin/plans/:id/deactivate'),
      async ({ request, params }) => {
        await record(request);
        const found = plans.find((p) => p.id === Number(params.id))!;
        found.is_active = false;
        return HttpResponse.json({ data: found });
      },
    ),
    http.get(url('/admin/pricing-policy'), () =>
      HttpResponse.json({ data: current }),
    ),
    http.get(url('/admin/pricing-policy/versions'), ({ request }) => {
      const p = Number(new URL(request.url).searchParams.get('page') ?? 1);
      return HttpResponse.json(
        page(
          p === 1
            ? [
                current,
                policy({
                  version: 6,
                  actor_name: 'Jun Abella',
                  reason: 'Welcome credits up',
                }),
              ]
            : [
                policy({
                  version: 1,
                  actor_user_id: null,
                  actor_name: null,
                  reason: 'Initial policy',
                  stores_adjusted: 0,
                }),
              ],
          p,
          2,
          3,
        ),
      );
    }),
    http.post(url('/admin/pricing-policy/preview'), async ({ request }) => {
      await record(request);
      return HttpResponse.json({
        data: {
          stores_affected: 23,
          per_field: {
            small_parcel_fee: 0,
            medium_parcel_fee: 23,
            cod_conversion_rate: 0,
            deferred_cod_premium_rate: 0,
          },
        },
      });
    }),
    http.post(url('/admin/pricing-policy'), async ({ request }) => {
      const body = await record(request);
      current = policy({
        version: 8,
        medium_fee_min: Number(body.medium_fee_min).toFixed(2),
        reason: String(body.reason),
      });
      return HttpResponse.json({ data: current }, { status: 201 });
    }),
  );
  return sent;
}

const open = async (path: string) => {
  signIn();
  const view = renderApp(path);
  await screen.findByRole('heading', { level: 1, name: 'Credit plans' });
  return view;
};

describe('Credit plans', () => {
  it('hangs every plan cheapest first, greys the one not offered, and shows its sales', async () => {
    mockApi([
      plan(2, 'bossing', { parcel_credits: 100, price: '800.00' }),
      plan(1, 'suki', { parcel_credits: 40, price: '340.00' }),
      plan(3, 'sakto', { price: '180.00' }),
      plan(4, 'pasko', {
        name: 'Pasko Promo',
        price: '240.00',
        is_active: false,
      }),
    ]);
    await open('/plans');
    const rack = await screen.findByRole('list', { name: /Credit plans/ });
    const names = within(rack)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('.nm')?.textContent);
    expect(names).toEqual(['Sakto', 'Pasko Promo', 'Suki', 'Bossing']);
    expect(rack.querySelectorAll('.load.off')).toHaveLength(1);
    expect(
      screen.getByText('3 plans on sale. Pasko Promo is not offered.'),
    ).toBeTruthy();
    expect(await screen.findByText('52 sold, ₱17,680')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Offer Pasko Promo again' }),
    ).toBeTruthy();
  });

  it('creates a plan with a key, and puts a taken code on the Code field', async () => {
    const sent = mockApi([plan(1, 'suki', { price: '340.00' })]);
    await open('/plans');
    await userEvent.click(screen.getByRole('button', { name: 'New plan' }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.type(within(sheet).getByLabelText('Code'), 'Suki');
    await userEvent.type(
      within(sheet).getByLabelText('Name stores see'),
      'Suki Plus',
    );
    await userEvent.type(within(sheet).getByLabelText('Parcel credits'), '60');
    await userEvent.type(within(sheet).getByLabelText('Price'), '495');
    await userEvent.click(
      within(sheet).getByRole('button', { name: 'Create plan' }),
    );
    expect(
      await within(sheet).findByText(
        'A credit plan with this code already exists.',
      ),
    ).toBeTruthy();
    expect(sent[0]).toMatchObject({
      path: '/api/v1/admin/plans',
      body: {
        code: 'suki',
        name: 'Suki Plus',
        parcel_credits: 60,
        price: 495,
        is_active: false,
      },
    });
    expect(sent[0]!.key).toBeTruthy();

    await userEvent.clear(within(sheet).getByLabelText('Code'));
    await userEvent.type(within(sheet).getByLabelText('Code'), 'suki-plus');
    await userEvent.click(
      within(sheet).getByRole('button', { name: 'Create plan' }),
    );
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(await screen.findByText(/Suki Plus created/)).toBeTruthy();
  });

  it('edits without a key, and stops offering only after the admin confirms', async () => {
    const sent = mockApi([plan(1, 'suki', { price: '340.00' })]);
    await open('/plans');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Edit Suki' }),
    );
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByLabelText('Code').hasAttribute('readonly')).toBe(
      true,
    );
    const price = within(sheet).getByLabelText('Price');
    await userEvent.clear(price);
    await userEvent.type(price, '320');
    await userEvent.click(
      within(sheet).getByRole('button', { name: 'Save changes' }),
    );
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      method: 'PATCH',
      key: null,
      body: { price: 320 },
    });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Stop offering Suki' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(sent).toHaveLength(1);
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Stop offering' }),
    );
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]!.path).toBe('/api/v1/admin/plans/1/deactivate');
    expect(sent[1]!.key).toBeTruthy();
  });
});

describe('Store pricing rules', () => {
  it('shows the board, catches crossed bounds, previews the effect, then saves one version with a reason', async () => {
    const sent = mockApi([]);
    await open('/plans?tab=pricing');
    expect(await screen.findByText('Current rules, version 7')).toBeTruthy();
    expect(
      screen.getByText('Stores choose between ₱30.00 and ₱60.00'),
    ).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Change rules' }));
    const lowest = await screen.findByLabelText(
      'Medium parcel fee, lowest a store can set',
    );
    const def = screen.getByLabelText(
      'Medium parcel fee, default for new stores',
    );
    await userEvent.clear(def);
    await userEvent.type(def, '25');
    await userEvent.click(
      screen.getByRole('button', { name: 'Preview the effect' }),
    );
    expect(
      await screen.findByText(
        /the default ₱25\.00 is below the lowest, ₱30\.00/,
      ),
    ).toBeTruthy();
    expect(sent).toHaveLength(0);

    await userEvent.clear(def);
    await userEvent.type(def, '45');
    await userEvent.clear(lowest);
    await userEvent.type(lowest, '35');
    await userEvent.click(
      screen.getByRole('button', { name: 'Preview the effect' }),
    );
    expect(
      await screen.findByText('Saving this changes prices for 23 stores'),
    ).toBeTruthy();
    expect(screen.getByText('Medium fee, lowest allowed')).toBeTruthy();

    // Editing a value drops the preview; the reason may change under it.
    await userEvent.type(lowest, '0');
    expect(
      screen.queryByText('Saving this changes prices for 23 stores'),
    ).toBeNull();
    // Back to exactly what was checked: the same preview holds again.
    await userEvent.clear(lowest);
    await userEvent.type(lowest, '35');
    await screen.findByText('Saving this changes prices for 23 stores');

    await userEvent.type(
      screen.getByLabelText('Why you are changing it (saved with the version)'),
      'Bulky parcels are rising in Lahug.',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Save version 8' }),
    );
    expect(
      await screen.findByText(/Version 8 saved\. 23 stores were adjusted/),
    ).toBeTruthy();
    const saves = sent.filter((s) => s.path === '/api/v1/admin/pricing-policy');
    expect(saves).toHaveLength(1);
    expect(saves[0]!.key).toBeTruthy();
    expect(saves[0]!.body).toMatchObject({
      medium_fee_min: 35,
      medium_fee_default: 45,
      reason: 'Bulky parcels are rising in Lahug.',
    });
    expect(await screen.findByText('Current rules, version 8')).toBeTruthy();
  });

  it('lists the versions with who saved them and pages through', async () => {
    mockApi([]);
    const { router } = await open('/plans?tab=versions');
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Current')).toBeTruthy();
    expect(within(table).getByText('Jun Abella')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByText('Initial policy')).toBeTruthy();
    expect(within(screen.getByRole('table')).getByText('System')).toBeTruthy();
    expect(router.state.location.search).toMatchObject({
      tab: 'versions',
      page: 2,
    });
  });
});
