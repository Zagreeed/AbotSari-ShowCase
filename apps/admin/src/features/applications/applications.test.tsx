import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderApp, signIn } from '@/test/render';
import { server, url } from '@/test/server';
import { NOW } from '@/test/setup';

import type { Application, Doc } from './api';
import { useReview } from './review-store';

const doc = (id: number, type: string, extra: Partial<Doc> = {}): Doc => ({
  id,
  document_type: type,
  review_status: 'pending',
  review_reason: null,
  expires_on: '2027-06-30',
  original_name: `${type}.jpg`,
  mime_type: 'image/jpeg',
  size_bytes: 1000,
  ...extra,
});

const application = (
  id: number,
  name: string,
  owner: string,
  submittedAt: string,
  extra: Partial<Application> = {},
): Application => ({
  id,
  name,
  address: '142 Gorordo Ave',
  barangay: 'Lahug',
  city: 'Cebu City',
  status: 'pending_review',
  listing_status: 'inactive',
  review_reason: null,
  submitted_at: submittedAt,
  reviewed_at: null,
  reviewer: null,
  owner: {
    id: id + 100,
    name: owner,
    email: `${id}@example.test`,
    mobile_number: '+639171234567',
  },
  parcel_capacity: 12,
  hours: [1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    is_closed: false,
    opens_at: '07:00:00',
    closes_at: '21:00:00',
  })),
  documents: [
    doc(id * 10 + 1, 'business_permit'),
    doc(id * 10 + 2, 'government_id'),
    doc(id * 10 + 3, 'barangay_clearance'),
    doc(id * 10 + 4, 'store_photo', { expires_on: null }),
  ],
  history: [
    {
      type: 'application',
      from: 'draft',
      to: 'pending_review',
      reason: null,
      occurred_at: submittedAt,
      actor: { id: id + 100, name: owner },
    },
  ],
  ...extra,
});

type Sent = { path: string; key: string | null; body: unknown };

/** A small in-memory admin API over `db`, recording every decision it is sent. */
function mockApi(db: Application[]) {
  const sent: Sent[] = [];
  const listed: URLSearchParams[] = [];
  const record = async (request: Request) => {
    sent.push({
      path: new URL(request.url).pathname,
      key: request.headers.get('Idempotency-Key'),
      body: await request.json(),
    });
  };
  const find = (id: unknown) => db.find((a) => a.id === Number(id));
  const decide = (id: unknown, patch: Partial<Application>) => {
    const app = find(id)!;
    Object.assign(app, patch, {
      reviewed_at: '2026-10-31T01:46:00+00:00',
      reviewer: { id: 7, name: 'Liza Manalo' },
    });
    return HttpResponse.json({ data: app });
  };
  server.use(
    http.get(url('/admin/store-applications/cities'), () =>
      HttpResponse.json({ data: ['Cebu City', 'Mandaue City'] }),
    ),
    http.get(
      url('/admin/store-applications/export'),
      () =>
        new HttpResponse(new Uint8Array([80, 75, 3, 4]), {
          headers: {
            'Content-Type':
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
        }),
    ),
    http.get(url('/admin/store-applications'), ({ request }) => {
      const params = new URL(request.url).searchParams;
      listed.push(params);
      const statuses = (params.get('status') ?? '').split(',');
      const city = params.get('city');
      const round = params.get('round');
      // Sent back at least once; a changes_requested row always is, as on the server.
      const sentBack = (a: Application) =>
        a.status === 'changes_requested' ||
        (a.history ?? []).some((h) => h.to === 'changes_requested');
      const rows = db.filter(
        (a) =>
          statuses.includes(a.status) &&
          (!city || a.city === city) &&
          (!round || (round === 'sent_back') === sentBack(a)),
      );
      const perPage = Number(params.get('per_page') ?? 15);
      return HttpResponse.json({
        data: rows.slice(0, perPage),
        links: { first: null, last: null, prev: null, next: null },
        meta: {
          current_page: 1,
          from: rows.length ? 1 : null,
          last_page: 1,
          links: [],
          path: null,
          per_page: perPage,
          to: Math.min(rows.length, perPage),
          total: rows.length,
        },
      });
    }),
    http.get(url('/admin/store-applications/:id'), ({ params }) => {
      const app = find(params.id);
      return app
        ? HttpResponse.json({ data: app })
        : HttpResponse.json({ message: 'Not found.' }, { status: 404 });
    }),
    http.get(
      url('/admin/store-applications/:id/documents/:doc'),
      () =>
        new HttpResponse(new Uint8Array([137, 80, 78, 71]), {
          headers: { 'Content-Type': 'image/png' },
        }),
    ),
    http.post(
      url('/admin/store-applications/:id/approve'),
      async ({ request, params }) => {
        await record(request);
        return decide(params.id, {
          status: 'approved',
          listing_status: 'active',
        });
      },
    ),
    http.post(
      url('/admin/store-applications/:id/reject'),
      async ({ request, params }) => {
        await record(request);
        const { reason } = sent.at(-1)!.body as { reason: string };
        return decide(params.id, { status: 'rejected', review_reason: reason });
      },
    ),
    http.post(
      url('/admin/store-applications/:id/request-changes'),
      async ({ request, params }) => {
        await record(request);
        const { reason } = sent.at(-1)!.body as { reason: string };
        return decide(params.id, {
          status: 'changes_requested',
          review_reason: reason,
        });
      },
    ),
    http.post(
      url('/admin/stores/:id/reactivate'),
      async ({ request, params }) => {
        await record(request);
        Object.assign(find(params.id)!, { listing_status: 'active' });
        return HttpResponse.json({ data: { id: Number(params.id) } });
      },
    ),
  );
  return { sent, listed };
}

const rosa = () =>
  application(
    31,
    'Tindahan ni Rosa',
    'Rosa Dizon',
    '2026-10-29T01:00:00+00:00',
  );
const joy = () =>
  application(
    32,
    "Joy's Sari-Sari",
    'Joy Bautista',
    '2026-10-30T00:00:00+00:00',
    {
      barangay: 'Tipolo',
      city: 'Mandaue City',
    },
  );

const bar = () => document.querySelector('.dbar') as HTMLElement;
const approveButton = () =>
  within(bar()).getByRole('button', { name: /Approve store/ });

async function openPage(db: Application[], path = '/applications') {
  signIn();
  const api = mockApi(db);
  const view = renderApp(path);
  // The first paint waits on the route chunk, the queue and the detail in turn.
  await screen.findByRole(
    'heading',
    { name: db[0]?.name ?? 'No applications waiting' },
    { timeout: 5000 },
  );
  return { ...api, ...view };
}

async function tickAll(user: ReturnType<typeof userEvent.setup>) {
  for (const name of [
    'Business permit',
    'Government ID',
    'Barangay clearance',
    'Store photo',
  ]) {
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${name}`) }),
    );
    await user.click(
      await screen.findByRole('checkbox', { name: 'Looks right' }),
    );
  }
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:doc');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.setSystemTime(NOW);
  useReview.setState({
    ticks: {},
    drafts: {},
    keys: {},
    outcomes: {},
    hold: null,
    sent: null,
    cancelled: null,
  });
});

describe('the queue', () => {
  it('opens the oldest waiting application first and keeps it in the URL', async () => {
    const { router } = await openPage([rosa(), joy()]);
    const queue = screen.getByRole('region', { name: 'Queue' });
    const cards = within(queue).getAllByRole('button', { name: /Sari|Rosa/ });
    expect(cards.map((c) => c.querySelector('b')?.textContent)).toEqual([
      'Tindahan ni Rosa',
      "Joy's Sari-Sari",
    ]);
    expect(cards[0]!.getAttribute('aria-current')).toBe('true');
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ id: 31 }),
    );
    expect(screen.getByText('2 waiting, oldest 2 d')).toBeTruthy();
    expect(within(queue).getByText(/over 2 days/)).toBeTruthy();
  });

  it('moves with j and k, and switches tabs and areas through the URL', async () => {
    const user = userEvent.setup();
    const sentBack = application(
      40,
      'Kuya Ben Variety',
      'Ben Santos',
      '2026-10-28T00:00:00+00:00',
      {
        status: 'changes_requested',
      },
    );
    const { router, listed } = await openPage([rosa(), joy(), sentBack]);
    await user.keyboard('j');
    await screen.findByRole('heading', { name: "Joy's Sari-Sari" });
    await user.keyboard('k');
    await screen.findByRole('heading', { name: 'Tindahan ni Rosa' });

    // The new tab opens its own first application, never one left over from the old list.
    await user.click(screen.getByRole('radio', { name: /Changes/ }));
    await screen.findByRole('heading', { name: 'Kuya Ben Variety' });
    expect(router.state.location.search).toMatchObject({
      tab: 'changes',
      id: 40,
    });

    await user.click(screen.getByRole('radio', { name: /Decided/ }));
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ tab: 'decided' }),
    );
    await waitFor(() =>
      expect(
        listed.some(
          (p) =>
            p.get('status') === 'approved,rejected' &&
            p.get('sort') === 'reviewed',
        ),
      ).toBe(true),
    );
    expect(await screen.findByText('Nothing decided yet')).toBeTruthy();
  });

  it('shows an all-clear when nothing is waiting, pointing at changes requested', async () => {
    const user = userEvent.setup();
    const sentBack = application(
      40,
      'Kuya Ben Variety',
      'Ben Santos',
      '2026-10-28T00:00:00+00:00',
      {
        status: 'changes_requested',
        review_reason: 'Retake the clearance.',
      },
    );
    signIn();
    mockApi([sentBack]);
    const { router } = renderApp('/applications');
    expect(await screen.findByText('All clear')).toBeTruthy();
    expect(
      screen.getByText('Nothing waiting', { selector: '.phead p' }),
    ).toBeTruthy();
    expect(
      screen.getByText(/1 sent back application is under Changes/),
    ).toBeTruthy();
    await user.click(
      screen.getByRole('button', { name: 'See sent back applications' }),
    );
    await screen.findByRole('heading', { name: 'Kuya Ben Variety' });
    expect(router.state.location.search).toMatchObject({ tab: 'changes' });
    expect(screen.getByText(/Retake the clearance\./)).toBeTruthy();
  });

  it('keeps resubmitted applications under Changes, ahead of ones still with the owner', async () => {
    const user = userEvent.setup();
    const resubmitted = application(
      41,
      'Aling Nena Store',
      'Nena Cruz',
      '2026-10-30T12:00:00+00:00',
      {
        history: [
          {
            type: 'application',
            from: 'pending_review',
            to: 'changes_requested',
            reason: 'Retake the permit.',
            occurred_at: '2026-10-29T00:00:00+00:00',
            actor: { id: 7, name: 'Liza Manalo' },
          },
          {
            type: 'application',
            from: 'changes_requested',
            to: 'pending_review',
            reason: null,
            occurred_at: '2026-10-30T12:00:00+00:00',
            actor: { id: 141, name: 'Nena Cruz' },
          },
        ],
      },
    );
    const withOwner = application(
      40,
      'Kuya Ben Variety',
      'Ben Santos',
      '2026-10-28T00:00:00+00:00',
      { status: 'changes_requested', reviewed_at: '2026-10-30T00:00:00+00:00' },
    );
    const { listed } = await openPage([rosa(), resubmitted, withOwner]);

    // Waiting holds first-round applications only.
    const queue = screen.getByRole('region', { name: 'Queue' });
    expect(within(queue).queryByText('Aling Nena Store')).toBeNull();
    expect(
      listed.some(
        (p) =>
          p.get('status') === 'pending_review' && p.get('round') === 'first',
      ),
    ).toBe(true);

    await user.click(screen.getByRole('radio', { name: /Changes/ }));
    await screen.findByRole('heading', { name: 'Aling Nena Store' });
    expect(
      listed.some(
        (p) =>
          p.get('status') === 'pending_review,changes_requested' &&
          p.get('round') === 'sent_back',
      ),
    ).toBe(true);
    const cards = within(queue).getAllByRole('button', {
      name: /Store|Variety/,
    });
    expect(within(cards[0]!).getByText('Resubmitted')).toBeTruthy();
    expect(within(cards[1]!).getByText('With owner')).toBeTruthy();
    expect(
      screen.getByText(/Retake the permit\./, { selector: '.reason' }),
    ).toBeTruthy();
    // Next never opens an application still with the owner.
    expect(
      within(bar()).queryByRole('button', { name: /Next: Kuya Ben/ }),
    ).toBeNull();
  });

  it(
    'says when the queue did not load, with a retry, never an old list',
    { timeout: 12_000 },
    async () => {
      signIn();
      let fail = true;
      mockApi([rosa()]);
      server.use(
        http.get(url('/admin/store-applications'), ({ request }) =>
          fail && new URL(request.url).searchParams.get('per_page') === '25'
            ? HttpResponse.json({ message: 'Server error.' }, { status: 500 })
            : undefined,
        ),
      );
      renderApp('/applications');
      expect(
        await screen.findByText("The queue didn't load", {}, { timeout: 8000 }),
      ).toBeTruthy();
      fail = false;
      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: 'Retry' }));
      await screen.findByRole('heading', { name: 'Tindahan ni Rosa' });
    },
  );

  it('exports the tab as an Excel download, with no token in a URL', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    await openPage([rosa()]);
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Export Excel' }));
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('store-applications-2026-10-31.xlsx');
    expect(link.href).toBe('blob:doc');
  });
});

describe('deciding', () => {
  it('keeps Approve locked until every document is ticked, and Shift+A with it', async () => {
    const user = userEvent.setup();
    const { sent } = await openPage([rosa()]);
    expect(approveButton()).toHaveProperty('disabled', true);
    expect(within(bar()).getByText('4 documents left to check.')).toBeTruthy();
    await user.keyboard('{Shift>}A{/Shift}');
    expect(document.querySelector('.toast')).toBeNull();

    await tickAll(user);
    expect(within(bar()).getByText('All 4 documents checked.')).toBeTruthy();
    expect(approveButton()).toHaveProperty('disabled', false);
    expect(sent).toHaveLength(0);
  });

  it('holds an approval for 10 seconds: Undo sends nothing, waiting it out sends it once', async () => {
    const user = userEvent.setup();
    const { sent } = await openPage([rosa(), joy()]);
    await tickAll(user);
    await user.click(approveButton());
    expect(
      within(bar()).getByText(/Approving Tindahan ni Rosa in 10 s/),
    ).toBeTruthy();
    // The countdown is on Undo itself too.
    expect(
      within(bar()).getByRole('button', { name: 'Undo approval' }).textContent,
    ).toBe('Undo · 10');
    // The countdown is on the bar while this application is open; no toast covers it.
    expect(document.querySelector('.toast')).toBeNull();
    await user.click(
      within(bar()).getByRole('button', { name: 'Undo approval' }),
    );
    expect(approveButton()).toBeTruthy();
    expect(sent).toHaveLength(0);

    await user.keyboard('{Shift>}A{/Shift}');
    expect(
      within(bar()).getByText(/Approving Tindahan ni Rosa in/),
    ).toBeTruthy();
    // Moving on keeps the hold running, now as a toast with its own Undo.
    await user.keyboard('j');
    await screen.findByRole('heading', { name: "Joy's Sari-Sari" });
    const toast = document.querySelector('.toast') as HTMLElement;
    expect(toast.textContent).toContain('Approving Tindahan ni Rosa in');
    expect(
      within(toast).getByRole('button', { name: 'Undo approval' }),
    ).toBeTruthy();
    vi.setSystemTime(NOW.getTime() + 11_000);
    await waitFor(() => expect(sent).toHaveLength(1));
    // The toast says how it went, and Open brings Rosa back though she left the Waiting list.
    const done = await screen.findByText(
      'Tindahan ni Rosa approved. Welcome credits added.',
    );
    await user.click(
      within(done.closest('.toast') as HTMLElement).getByRole('button', {
        name: 'Open',
      }),
    );
    await screen.findByRole('heading', { name: 'Tindahan ni Rosa' });
    expect(document.querySelector('.toast')).toBeNull();
    expect(sent[0]).toMatchObject({
      path: '/api/v1/admin/store-applications/31/approve',
      body: { document_ids: [311, 312, 313, 314] },
    });
    expect(sent[0]!.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByText('Aprubado')).toBeTruthy();
    expect(within(bar()).getByText(/Approved by you/)).toBeTruthy();
    expect(within(bar()).getByText(/Listed for shoppers\./)).toBeTruthy();
    expect(
      within(bar()).getByRole('button', { name: /Next: Joy/ }),
    ).toBeTruthy();
  });

  it('says it is approving while the approval is on its way', async () => {
    const user = userEvent.setup();
    await openPage([rosa()]);
    let answer: () => void = () => {};
    server.use(
      http.post(
        url('/admin/store-applications/:id/approve'),
        () =>
          new Promise<Response>((resolve) => {
            answer = () =>
              resolve(
                HttpResponse.json({
                  data: { ...rosa(), status: 'approved' },
                }),
              );
          }),
      ),
    );
    await tickAll(user);
    await user.keyboard('{Shift>}A{/Shift}');
    vi.setSystemTime(NOW.getTime() + 11_000);
    expect(
      await within(bar()).findByText('Approving Tindahan ni Rosa…'),
    ).toBeTruthy();
    expect(
      within(bar()).getByRole('button', { name: 'Approving' }).className,
    ).toContain('busy');
    answer();
    expect(await within(bar()).findByText(/Approved/)).toBeTruthy();
  });

  it('warns from another application when an approval did not go through', async () => {
    const user = userEvent.setup();
    await openPage([rosa(), joy()]);
    server.use(
      http.post(url('/admin/store-applications/:id/approve'), () =>
        HttpResponse.json(
          {
            message: 'Invalid transition.',
            errors: { domain: ['STORE_APPLICATION_INVALID_TRANSITION'] },
          },
          { status: 409 },
        ),
      ),
    );
    await tickAll(user);
    await user.keyboard('{Shift>}A{/Shift}');
    await user.keyboard('j');
    await screen.findByRole('heading', { name: "Joy's Sari-Sari" });
    vi.setSystemTime(NOW.getTime() + 11_000);
    const warn = await screen.findByRole('alert');
    expect(warn.textContent).toContain("Tindahan ni Rosa wasn't approved yet");
    await user.click(within(warn).getByRole('button', { name: 'Dismiss' }));
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('re-lists an approved store that was unlisted', async () => {
    const approved = application(
      50,
      'Bahay Kubo Store',
      'Lito Garcia',
      '2026-10-27T00:00:00+00:00',
      {
        status: 'approved',
        reviewed_at: '2026-10-30T02:00:00+00:00',
        reviewer: { id: 9, name: 'Jun Abella' },
      },
    );
    signIn();
    const { sent } = mockApi([approved]);
    renderApp('/applications?tab=decided');
    await screen.findByRole('heading', { name: 'Bahay Kubo Store' });
    expect(within(bar()).getByText(/Approved by Jun Abella/)).toBeTruthy();
    await userEvent
      .setup()
      .click(within(bar()).getByRole('button', { name: 'List for shoppers' }));
    await waitFor(() =>
      expect(within(bar()).getByText(/Listed for shoppers\./)).toBeTruthy(),
    );
    expect(sent[0]).toMatchObject({
      path: '/api/v1/admin/stores/50/reactivate',
      body: { reason: 'Listed again from the approved application.' },
    });
    expect(sent[0]!.key).toBeTruthy();
  });

  it('checks before offering to send again after no answer, and re-sends with the same key', async () => {
    const user = userEvent.setup();
    const { sent } = await openPage([rosa()]);
    let drop = true;
    const keys: (string | null)[] = [];
    server.use(
      http.post(url('/admin/store-applications/:id/approve'), ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'));
        return drop ? HttpResponse.error() : undefined;
      }),
    );
    await tickAll(user);
    await user.click(approveButton());
    vi.setSystemTime(NOW.getTime() + 11_000);
    expect(await screen.findByText(/We didn.t hear back/)).toBeTruthy();
    expect(
      within(bar()).getByText(/still waiting, so nothing was decided/),
    ).toBeTruthy();
    drop = false;
    await user.click(within(bar()).getByRole('button', { name: 'Send again' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(sent[0]!.key).toBe(keys[0]);
  });

  it('says who got there first when someone else already decided', async () => {
    const user = userEvent.setup();
    const db = [rosa()];
    await openPage(db);
    server.use(
      http.post(url('/admin/store-applications/:id/approve'), () => {
        Object.assign(db[0]!, {
          status: 'changes_requested',
          reviewed_at: '2026-10-31T01:41:00+00:00',
          reviewer: { id: 9, name: 'Jun Abella' },
          history: [
            ...db[0]!.history!,
            {
              type: 'application',
              from: 'pending_review',
              to: 'changes_requested',
              reason: 'Blurry.',
              occurred_at: '2026-10-31T01:41:00+00:00',
              actor: { id: 9, name: 'Jun Abella' },
            },
          ],
        });
        return HttpResponse.json(
          {
            message: 'Invalid transition.',
            errors: { domain: ['STORE_APPLICATION_INVALID_TRANSITION'] },
          },
          { status: 409 },
        );
      }),
    );
    await tickAll(user);
    await user.click(approveButton());
    vi.setSystemTime(NOW.getTime() + 11_000);
    const alert = await within(bar()).findByRole('alert');
    expect(alert.textContent).toContain('Someone else already reviewed this.');
    expect(alert.textContent).toContain('Jun Abella requested changes at 9:41');
    await user.click(
      within(bar()).getByRole('button', { name: 'Refresh application' }),
    );
    expect(
      await within(bar()).findByText(/Sent back to Rosa Dizon by Jun Abella/),
    ).toBeTruthy();
  });

  it('explains a refused approval and asks for the expired document', async () => {
    const user = userEvent.setup();
    const db = [rosa()];
    await openPage(db);
    server.use(
      http.post(url('/admin/store-applications/:id/approve'), () => {
        db[0]!.documents![1]!.expires_on = '2026-10-02';
        return HttpResponse.json(
          {
            message: 'Not approvable.',
            errors: { domain: ['STORE_APPLICATION_NOT_APPROVABLE'] },
          },
          { status: 409 },
        );
      }),
    );
    await tickAll(user);
    await user.click(approveButton());
    vi.setSystemTime(NOW.getTime() + 11_000);
    expect(
      await within(bar()).findByText(
        /The government id expired on 2 Oct 2026/i,
      ),
    ).toBeTruthy();
    await user.click(
      within(bar()).getByRole('button', { name: 'Request a new ID' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Request changes',
    });
    expect(
      within(dialog).getByRole('checkbox', { name: 'Government ID' }),
    ).toHaveProperty('checked', true);
    expect(
      within(dialog).getByRole('checkbox', { name: 'Business permit' }),
    ).toHaveProperty('checked', false);
  });

  it('blocks approval of an expired document before sending anything', async () => {
    const expired = rosa();
    expired.documents![1]!.expires_on = '2026-10-31';
    await openPage([expired]);
    expect(screen.getByText('1 expired')).toBeTruthy();
    expect(
      screen.getByText('Expired', { selector: '.film .pill' }),
    ).toBeTruthy();
    expect(approveButton()).toHaveProperty('disabled', true);
  });

  it('rejects only with a reason, shows the server wording, and keeps the draft', async () => {
    const user = userEvent.setup();
    const { sent } = await openPage([rosa()]);
    await user.keyboard('r');
    let dialog = await screen.findByRole('dialog', {
      name: 'Reject Tindahan ni Rosa?',
    });
    const submit = () =>
      within(dialog).getByRole('button', { name: /Reject application/ });
    await user.type(
      within(dialog).getByLabelText('Reason the owner will read'),
      'Fake',
    );
    expect(submit()).toHaveProperty('disabled', true);
    await user.click(
      within(dialog).getByRole('button', { name: 'Keep reviewing' }),
    );

    await user.click(within(bar()).getByRole('button', { name: 'Reject' }));
    dialog = await screen.findByRole('dialog', {
      name: 'Reject Tindahan ni Rosa?',
    });
    const field = within(dialog).getByLabelText('Reason the owner will read');
    expect(field).toHaveProperty('value', 'Fake');
    await user.type(field, ' store, not a real shop.');

    server.use(
      http.post(
        url('/admin/store-applications/:id/reject'),
        () =>
          HttpResponse.json(
            {
              message: 'Invalid.',
              errors: { reason: ['The reason may not contain links.'] },
            },
            { status: 422 },
          ),
        { once: true },
      ),
    );
    await user.click(submit());
    expect(
      await within(dialog).findByText('The reason may not contain links.'),
    ).toBeTruthy();
    await user.click(submit());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sent.at(-1)).toMatchObject({
      body: { reason: 'Fake store, not a real shop.' },
    });
    expect(await screen.findByText('Tinanggihan')).toBeTruthy();
    expect(within(bar()).getByText(/Rejected by you/)).toBeTruthy();
  });

  it('sends changes back only with at least one document picked', async () => {
    const user = userEvent.setup();
    const { sent } = await openPage([rosa()]);
    await user.keyboard('c');
    const dialog = await screen.findByRole('dialog', {
      name: 'Request changes',
    });
    await user.type(
      within(dialog).getByLabelText('What to fix'),
      'The clearance is cut off.',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Send back to owner' }),
    );
    expect(
      await within(dialog).findByText('Pick at least one document to redo.'),
    ).toBeTruthy();
    expect(sent).toHaveLength(0);
    await user.click(
      within(dialog).getByRole('checkbox', { name: 'Barangay clearance' }),
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Send back to owner' }),
    );
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      path: '/api/v1/admin/store-applications/31/request-changes',
      body: { reason: 'The clearance is cut off.', document_ids: [313] },
    });
    expect(await screen.findByText('Ibinalik')).toBeTruthy();
  });
});

describe('the document viewer', () => {
  const picked = () =>
    screen
      .getAllByRole('button', { pressed: true })
      .find((b) => b.classList.contains('fi'))
      ?.textContent?.split(',')[0];

  it('ticks with Space and moves on to the next unchecked document', async () => {
    const user = userEvent.setup();
    await openPage([rosa()]);
    expect(picked()).toBe('Business permit');
    await user.keyboard(' ');
    await waitFor(() => expect(picked()).toBe('Government ID'));
    expect(within(bar()).getByText('3 documents left to check.')).toBeTruthy();

    // Space on a ticked document unticks it and stays put.
    await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(picked()).toBe('Business permit'));
    await user.keyboard(' ');
    expect(within(bar()).getByText('4 documents left to check.')).toBeTruthy();
    expect(picked()).toBe('Business permit');

    for (let i = 0; i < 4; i++) await user.keyboard(' ');
    expect(
      await within(bar()).findByText('All 4 documents checked.'),
    ).toBeTruthy();
    expect(approveButton()).toHaveProperty('disabled', false);

    // While the approval is held, the documents are frozen.
    await user.keyboard('{Shift>}A{/Shift}');
    await user.keyboard(' ');
    expect(useReview.getState().ticks).toEqual({
      311: true,
      312: true,
      313: true,
      314: true,
    });
  });

  it('leaves Space to a focused button outside the viewer', async () => {
    const user = userEvent.setup();
    await openPage([rosa()]);
    within(bar()).getByRole('button', { name: 'Reject' }).focus();
    await user.keyboard(' ');
    expect(
      await screen.findByRole('dialog', { name: 'Reject Tindahan ni Rosa?' }),
    ).toBeTruthy();
    expect(useReview.getState().ticks).toEqual({});
  });

  it('previews the store photo on the card and every document in the filmstrip, as thumbnails', async () => {
    const asked: string[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/documents/'))
        asked.push(new URL(request.url).pathname + new URL(request.url).search);
    });
    await openPage([rosa()]);
    const queue = screen.getByRole('region', { name: 'Queue' });
    expect(
      await within(queue).findByRole('img', {
        name: 'Tindahan ni Rosa store photo',
      }),
    ).toBeTruthy();
    await waitFor(() =>
      expect(document.querySelectorAll('.film .ft img')).toHaveLength(4),
    );
    expect(asked).toContain(
      '/api/v1/admin/store-applications/31/documents/314?size=thumb',
    );
    expect(asked).toContain(
      '/api/v1/admin/store-applications/31/documents/311',
    );
    server.events.removeAllListeners();
  });

  it('streams the document with the token and frees it when another one opens', async () => {
    const user = userEvent.setup();
    const auth: (string | null)[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/documents/'))
        auth.push(request.headers.get('Authorization'));
    });
    await openPage([rosa()]);
    await screen.findByRole('img', {
      name: 'Business permit sent by the owner',
    });
    await user.click(screen.getByRole('button', { name: 'Next document' }));
    await screen.findByRole('img', { name: 'Government ID sent by the owner' });
    expect(URL.revokeObjectURL).toHaveBeenCalled();
    expect(auth[0]).toBe('Bearer 1|test-token');
    server.events.removeAllListeners();
  });

  it(
    'tells a missing file apart from a document that did not load',
    { timeout: 12_000 },
    async () => {
      signIn();
      mockApi([rosa()]);
      let status = 404;
      server.use(
        http.get(url('/admin/store-applications/:id/documents/:doc'), () =>
          HttpResponse.json({ message: 'Gone.' }, { status }),
        ),
      );
      renderApp('/applications');
      expect(await screen.findByText('This file is missing')).toBeTruthy();
      status = 503;
      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: /^Government ID/ }));
      expect(
        await screen.findByText(
          "The document didn't load",
          {},
          { timeout: 8000 },
        ),
      ).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    },
  );
});
