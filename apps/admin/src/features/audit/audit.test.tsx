import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { renderApp, signIn } from '@/test/render';
import { calmAttention, server, url } from '@/test/server';

import type { AuditRow } from './actions';

const row = (id: number, extra: Partial<AuditRow> = {}): AuditRow => ({
  id,
  actor: { id: 7, role: 'administrator', name: 'Liza Manalo' },
  subject_type: 'Store',
  subject_id: 12,
  subject_label: 'JM Sari-Sari',
  action: 'store_credits.adjusted',
  outcome: 'success',
  metadata: { credits: 20, why: 'goodwill', reason: 'Charged twice' } as never,
  occurred_at: '2026-10-31T01:40:00+00:00',
  ...extra,
});

const page = (items: unknown[], total = items.length) => ({
  data: items,
  links: { first: null, last: null, prev: null, next: null },
  meta: {
    current_page: 1,
    from: 1,
    last_page: Math.max(1, Math.ceil(total / 20)),
    links: [],
    path: '',
    per_page: 20,
    to: items.length,
    total,
  },
});

const refusedRow = row(2, {
  actor: { id: 9, role: 'administrator', name: 'Carmela Uy' },
  subject_type: 'User',
  subject_id: 40,
  subject_label: 'Mia Reyes',
  action: 'account.deactivated',
  outcome: 'refused',
  metadata: {
    code: 'ACCOUNT_HAS_ACTIVE_OBLIGATIONS',
    message: 'This account has active operational or payment obligations.',
    reason: 'Repeated no-shows',
  } as never,
  occurred_at: '2026-10-31T01:12:00+00:00',
});

function mockAudit() {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get(url('/admin/audit-logs'), ({ request }) => {
      const query = new URL(request.url).searchParams;
      if (query.get('per_page') === '1')
        return HttpResponse.json(page([refusedRow], 1));
      queries.push(query);
      return HttpResponse.json(
        page(
          query.get('user_id') === '404'
            ? []
            : [
                row(1),
                refusedRow,
                row(3, {
                  actor: null,
                  action: 'booking.expired',
                  subject_label: null,
                  subject_type: 'Booking',
                  subject_id: 20419,
                  metadata: null as never,
                }),
              ],
          3,
        ),
      );
    }),
  );
  return queries;
}

describe('Audit log', () => {
  it('names the refused attempts today and lists who did what to what', async () => {
    mockAudit();
    signIn();
    renderApp('/audit');
    await screen.findByRole('heading', { level: 1, name: 'Audit log' });
    expect(
      await screen.findByText(
        '1 refused attempt today: the latest, deactivated an account at 9:12 AM',
      ),
    ).toBeTruthy();
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Added parcel credits')).toBeTruthy();
    expect(within(table).getByText('20 credits, goodwill')).toBeTruthy();
    expect(within(table).getByText('Booking #20419')).toBeTruthy();
    expect(within(table).getByText('Refused')).toBeTruthy();
  });

  it('maps the filters onto the API and expands a refused row to its code', async () => {
    const queries = mockAudit();
    signIn();
    const { router } = renderApp(
      '/audit?outcome=refused&who=administrator&group=accounts&period=today',
    );
    const table = await screen.findByRole('table');
    const last = queries.at(-1)!;
    expect(last.get('outcome')).toBe('refused');
    expect(last.get('role')).toBe('administrator');
    expect(last.get('type')).toBe('account.');
    expect(last.get('from')).toBe('2026-10-31');
    expect(last.get('to')).toBe('2026-10-31');

    const refused = within(table).getByText('Mia Reyes').closest('tr')!;
    await userEvent.click(
      within(refused).getByRole('button', { name: 'Show details' }),
    );
    expect(
      await screen.findByText(/Code ACCOUNT_HAS_ACTIVE_OBLIGATIONS/),
    ).toBeTruthy();
    expect(screen.getByText('Repeated no-shows')).toBeTruthy();

    await userEvent.click(
      within(table).getByRole('button', { name: "Only Carmela Uy's events" }),
    );
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ user: 9 }),
    );
    await waitFor(() => expect(queries.at(-1)!.get('user_id')).toBe('9'));
  });

  it('says what was searched when nothing matches, and clears the filters', async () => {
    const queries = mockAudit();
    signIn();
    const { router } = renderApp('/audit?user=404&outcome=success');
    expect(await screen.findByText('Nothing matches')).toBeTruthy();
    await userEvent.click(
      screen.getByRole('button', { name: 'Clear filters' }),
    );
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        outcome: 'all',
        who: 'all',
      }),
    );
    expect(queries.at(-1)!.get('user_id')).toBeNull();
  });
});

describe('System', () => {
  it('shows health, alerts and the activity log, with the log filters in the query', async () => {
    const activity: URLSearchParams[] = [];
    server.use(
      http.get(url('/admin/alerts'), () =>
        HttpResponse.json(
          page([
            {
              id: 'failed_job:9f3c',
              severity: 'error',
              type: 'failed_job',
              message:
                'A queued job failed. Inspect protected logs using its UUID.',
              context: { uuid: '9f3c', queue: 'notifications' },
              occurred_at: '2026-10-31T01:32:00+00:00',
            },
          ]),
        ),
      ),
      http.get(url('/admin/system-activity'), ({ request }) => {
        activity.push(new URL(request.url).searchParams);
        return HttpResponse.json(page([row(1)]));
      }),
    );
    signIn();
    const { router } = renderApp('/system');
    await screen.findByRole('heading', { level: 1, name: 'System' });
    expect(
      await screen.findByText(
        'The scheduler has never run and 2 jobs failed in the last 24 h',
      ),
    ).toBeTruthy();
    expect(await screen.findByText(/A queued job failed/)).toBeTruthy();
    expect(screen.getByText('uuid: 9f3c, queue: notifications')).toBeTruthy();
    expect(
      await screen.findByText('Added parcel credits: JM Sari-Sari'),
    ).toBeTruthy();

    await userEvent.click(screen.getByRole('radio', { name: 'Payments' }));
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ type: 'payments' }),
    );
    await waitFor(() =>
      expect(activity.at(-1)!.get('type')).toContain('payment.'),
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Admin actions' }));
    await waitFor(() =>
      expect(activity.at(-1)!.get('role')).toBe('administrator'),
    );
  });

  it('stamps a calm system', async () => {
    server.use(
      http.get(url('/admin/attention'), () =>
        HttpResponse.json({ data: calmAttention }),
      ),
      http.get(url('/admin/alerts'), () => HttpResponse.json(page([]))),
      http.get(url('/admin/system-activity'), () =>
        HttpResponse.json(page([])),
      ),
    );
    signIn();
    renderApp('/system');
    expect(
      await screen.findByText(
        'Every worker checked in within the last 5 minutes',
      ),
    ).toBeTruthy();
    expect(await screen.findByText('No alerts')).toBeTruthy();
    expect(await screen.findByText('No activity today')).toBeTruthy();
  });
});
