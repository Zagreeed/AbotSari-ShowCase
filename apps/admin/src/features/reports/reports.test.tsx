import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { renderApp, signIn } from '@/test/render';
import { server, url } from '@/test/server';

import type { Catalogue, Definition, Pin, Report, Schedule } from './api';

const section = (
  key: string,
  orientation = 'portrait',
  audiences = ['internal', 'partner', 'investor'],
) => ({
  key,
  title:
    key === 'cover'
      ? 'Cover'
      : key === 'audit_extract'
        ? 'Administrator actions'
        : key === 'store_league'
          ? 'Every store'
          : key.replace('_', ' '),
  summary: `${key} summary`,
  icon: 'file-text',
  orientation,
  formats: key === 'booking_demand' ? ['chart', 'table', 'both'] : [],
  audiences,
  method: null,
  pinnable: key !== 'cover',
});

const catalogue: Catalogue = {
  sections: [
    section('cover'),
    section('key_numbers'),
    section('booking_demand', 'landscape'),
    section('store_league', 'landscape', ['internal', 'partner']),
    section('audit_extract', 'landscape', ['internal']),
  ],
  templates: [
    {
      key: 'exec',
      name: 'Executive summary',
      for: 'Partners, LGUs, investors',
      icon: 'presentation-chart',
      tone: 'o',
      audience: 'partner',
      sections: ['cover', 'key_numbers', 'booking_demand'],
      landscape_pages: 1,
    },
    {
      key: 'net',
      name: 'Store network report',
      for: 'Area coordinators, operations',
      icon: 'storefront',
      tone: 't',
      audience: 'internal',
      sections: ['cover', 'store_league', 'audit_extract'],
      landscape_pages: 2,
    },
    {
      key: 'blank',
      name: 'Blank report',
      for: 'You pick every section',
      icon: 'plus',
      tone: 'n',
      audience: 'internal',
      sections: ['cover'],
      landscape_pages: 0,
    },
  ],
};

const definition = (keys: string[], audience = 'internal'): Definition => ({
  period: { preset: 'this_month', from: null, to: null },
  compare: true,
  area: null,
  audience,
  show_store_names: true,
  confidential: false,
  sections: keys.map((key) => ({
    key,
    on: true,
    format: null,
    label: null,
    note: null,
    finding_notes: [],
    scope: null,
  })),
});

const report = (id: number, extra: Partial<Report> = {}): Report => ({
  id,
  title: 'October 2026 network summary',
  template: 'net',
  status: 'draft',
  step: 2,
  definition: definition(['cover', 'store_league', 'audit_extract']),
  progress: null,
  period: null,
  pages: null,
  size_bytes: null,
  error: null,
  summary: null,
  scheduled: false,
  author: { id: 7, name: 'Liza Manalo' },
  generated_at: null,
  created_at: '2026-10-31T01:00:00+00:00',
  updated_at: '2026-10-31T01:40:00+00:00',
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
    per_page: 10,
    to: items.length,
    total: items.length,
  },
});

type Sent = {
  method: string;
  path: string;
  key: string | null;
  body: Record<string, unknown> | null;
};

/** An in-memory Reports API: drafts and made reports, schedules and pins, recording every write. */
function mockReports(
  start: Report[] = [],
  schedules: Schedule[] = [],
  pins: Pin[] = [],
) {
  const sent: Sent[] = [];
  const reports = new Map(start.map((r) => [r.id, r]));
  let nextId = 40;
  const record = async (request: Request) => {
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    sent.push({
      method: request.method,
      path: new URL(request.url).pathname,
      key: request.headers.get('Idempotency-Key'),
      body,
    });
    return body ?? {};
  };
  server.use(
    http.get(url('/admin/reports/catalogue'), () =>
      HttpResponse.json({ data: catalogue }),
    ),
    http.get(url('/admin/reports'), ({ request }) => {
      const status = new URL(request.url).searchParams.get('status');
      const all = [...reports.values()];
      return HttpResponse.json(
        page(
          status === 'draft'
            ? all.filter((r) => r.status === 'draft')
            : all.filter((r) => r.status !== 'draft'),
        ),
      );
    }),
    http.post(url('/admin/reports'), async ({ request }) => {
      const body = await record(request);
      const template = String(body.template);
      const made = report(nextId++, {
        title: String(body.title),
        template,
        definition: definition(
          catalogue.templates.find((t) => t.key === template)?.sections ?? [
            'cover',
          ],
          template === 'exec' ? 'partner' : 'internal',
        ),
      });
      reports.set(made.id, made);
      return HttpResponse.json({ data: made }, { status: 201 });
    }),
    http.get(url('/admin/reports/:id'), ({ params }) => {
      const found = reports.get(Number(params.id));
      return found
        ? HttpResponse.json({ data: found })
        : HttpResponse.json({ message: 'Not found.' }, { status: 404 });
    }),
    http.patch(url('/admin/reports/:id'), async ({ request, params }) => {
      const body = await record(request);
      const old = reports.get(Number(params.id))!;
      const next = {
        ...old,
        ...(body as Partial<Report>),
        status: 'draft',
        updated_at: new Date(Date.now() + sent.length * 1000).toISOString(),
      };
      reports.set(old.id, next);
      return HttpResponse.json({ data: next });
    }),
    http.delete(url('/admin/reports/:id'), async ({ request, params }) => {
      await record(request);
      reports.delete(Number(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(url('/admin/reports/:id/preview'), ({ params }) => {
      const r = reports.get(Number(params.id))!;
      const on = r.definition.sections.filter((s) => s.on);
      return HttpResponse.json({
        data: {
          html: `<html><body>${on.map((s, i) => `<section class="sheet" id="page-${i + 1}"><h2>${s.key}</h2></section>`).join('')}</body></html>`,
          pages: on.map((s, i) => ({
            n: i + 1,
            section: s.key,
            title: catalogue.sections.find((c) => c.key === s.key)!.title,
            orientation: catalogue.sections.find((c) => c.key === s.key)!
              .orientation,
          })),
          period: { from: '2026-10-01', to: '2026-10-31' },
        },
      });
    }),
    http.post(
      url('/admin/reports/:id/generate'),
      async ({ request, params }) => {
        await record(request);
        const r = reports.get(Number(params.id))!;
        const building = {
          ...r,
          status: 'building',
          progress: { done: 1, total: 3, label: 'Every store' },
          period: { from: '2026-10-01', to: '2026-10-31' },
        };
        reports.set(r.id, building);
        return HttpResponse.json({ data: building });
      },
    ),
    http.get(url('/admin/report-schedules'), () =>
      HttpResponse.json({ data: schedules }),
    ),
    http.get(url('/admin/report-schedules/recipients'), () =>
      HttpResponse.json({
        data: [
          { id: 7, name: 'Liza Manalo' },
          { id: 8, name: 'Jun Abella' },
        ],
      }),
    ),
    http.post(url('/admin/report-schedules'), async ({ request }) => {
      const body = await record(request);
      return HttpResponse.json(
        {
          data: {
            id: 3,
            title: 'October 2026 network summary',
            template: 'net',
            frequency: body.frequency,
            day: body.day,
            time: body.time,
            active: true,
            audience: 'internal',
            sections: 3,
            recipients: [],
            last_run_at: null,
            next_run_at: '2026-11-01T00:00:00+00:00',
          },
        },
        { status: 201 },
      );
    }),
    http.get(url('/admin/report-pins'), () =>
      HttpResponse.json({ data: pins }),
    ),
    http.post(url('/admin/report-pins'), async ({ request }) => {
      const body = await record(request);
      const pin = {
        id: 9,
        section: String(body.section),
        label: String(body.label),
        scope: body.scope as Pin['scope'],
        finding: null,
        note: null,
        created_at: '2026-10-31T01:42:00+00:00',
      };
      pins.push(pin);
      return HttpResponse.json({ data: pin }, { status: 201 });
    }),
  );
  return { sent, reports };
}

describe('Reports', () => {
  it('starts empty: four steps, templates, and an honest empty list', async () => {
    signIn();
    mockReports();
    renderApp('/reports');
    expect(
      await screen.findByRole('heading', { name: 'Reports', level: 1 }),
    ).toBeTruthy();
    expect(
      await screen.findByText('No reports yet', { selector: '.h3' }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Nothing scheduled. A monthly summary on the 1st is a good start.',
      ),
    ).toBeTruthy();
    const road = screen.getByRole('region', { name: 'How a report gets made' });
    expect(within(road).getAllByRole('link')).toHaveLength(4);
    expect(
      await screen.findByRole('button', { name: /Executive summary/ }),
    ).toBeTruthy();
  });

  it('lists drafts, made reports by status, and schedules', async () => {
    signIn();
    mockReports(
      [
        report(1),
        report(2, {
          title: 'September summary',
          status: 'ready',
          pages: 9,
          period: { from: '2026-09-01', to: '2026-09-30' },
        }),
        report(3, {
          title: 'Q3 money',
          status: 'failed',
          error: "The PDF couldn't be made.",
        }),
        report(4, {
          title: 'Lahug capacity',
          status: 'building',
          progress: { done: 3, total: 9, label: 'Every store' },
        }),
      ],
      [
        {
          id: 1,
          title: 'Monthly network summary',
          template: 'exec',
          frequency: 'monthly',
          day: 1,
          time: '08:00',
          active: true,
          audience: 'partner',
          sections: 9,
          recipients: [{ id: 7, name: 'Liza Manalo' }],
          last_run_at: null,
          next_run_at: '2026-11-01T00:00:00+00:00',
        },
      ],
    );
    renderApp('/reports');
    expect(
      await screen.findByText('1 report failed to build: Q3 money'),
    ).toBeTruthy();
    const draft = await screen.findByRole('region', {
      name: 'Draft: October 2026 network summary',
    });
    expect(
      within(draft).getByRole('link', { name: /Continue at Scope/ }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /PDF/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Retry/ })).toBeTruthy();
    expect(screen.getByText('Section 4 of 9')).toBeTruthy();
    expect(
      screen.getByText(/Every month on the 1st at 8:00 AM, to Liza Manalo/),
    ).toBeTruthy();
  });

  it('makes a draft from a template card and opens it at Scope', async () => {
    signIn();
    const { sent } = mockReports();
    const { router } = renderApp('/reports');
    await userEvent.click(
      await screen.findByRole('button', { name: /Executive summary/ }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/reports/40'),
    );
    expect(router.state.location.search).toEqual({ step: 'scope' });
    const post = sent.find((s) => s.method === 'POST')!;
    expect(post.body).toEqual({
      title: 'October 2026 network summary',
      template: 'exec',
    });
    expect(post.key).toBeTruthy();
    expect(
      await screen.findByText(
        'Written for partners: no personal names or contact details',
      ),
    ).toBeTruthy();
  });

  it('names a new report at Purpose before anything is saved', async () => {
    signIn();
    const { sent } = mockReports();
    const { router } = renderApp('/reports/new');
    await userEvent.click(
      await screen.findByRole('button', { name: /Store network report/ }),
    );
    const titleInput = screen.getByLabelText('Report title');
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, 'Lahug capacity');
    expect(sent).toHaveLength(0);
    await userEvent.click(
      screen.getByRole('button', { name: 'Continue to Scope' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/reports/40'),
    );
    expect(sent[0]!.body).toEqual({ title: 'Lahug capacity', template: 'net' });
  });

  it('turns off what partners may not read, and saves the draft whole', async () => {
    signIn();
    const { sent } = mockReports([report(1)]);
    renderApp('/reports/1?step=scope');
    await userEvent.click(
      await screen.findByRole('radio', { name: /Partner/ }),
    );
    expect(
      screen.getByText('Turned off for partners: Administrator actions.'),
    ).toBeTruthy();
    await waitFor(
      () => expect(sent.some((s) => s.method === 'PATCH')).toBe(true),
      { timeout: 3000 },
    );
    const saved = sent.filter((s) => s.method === 'PATCH').at(-1)!.body as {
      definition: Definition;
    };
    expect(saved.definition.audience).toBe('partner');
    expect(saved.definition.sections.map((s) => [s.key, s.on])).toEqual([
      ['cover', true],
      ['store_league', true],
      ['audit_extract', false],
    ]);
  });

  it('shows the sections with their page shape, and a live preview of the pages', async () => {
    signIn();
    mockReports([report(1, { step: 3 })]);
    renderApp('/reports/1?step=content');
    const list = await screen.findByRole('grid', { name: 'Report sections' });
    expect(within(list).getAllByRole('row')).toHaveLength(3);
    expect(within(list).getAllByText('Wide page')).toHaveLength(2);
    expect(await screen.findByTitle('Page 2: Every store')).toBeTruthy();
    const frame = screen.getByTitle('Page 1: Cover');
    expect(frame.getAttribute('sandbox')).toBe('');
  });

  it('makes the PDF from Review and follows its progress', async () => {
    signIn();
    const { sent, reports } = mockReports([report(1, { step: 4 })]);
    renderApp('/reports/1?step=review');
    expect(await screen.findByTitle(/Page 1 of 3: Cover/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Make the PDF' }));
    expect(await screen.findByText('Making your PDF')).toBeTruthy();
    expect(screen.getByText('Section 2 of 3: Every store')).toBeTruthy();
    expect(sent.find((s) => s.path.endsWith('/generate'))!.key).toBeTruthy();
    reports.set(
      1,
      report(1, {
        status: 'ready',
        pages: 7,
        size_bytes: 1_200_000,
        summary: 'Bookings: 40',
        generated_at: '2026-10-31T01:50:00+00:00',
      }),
    );
    expect(
      await screen.findByText('Ready', {}, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Download PDF/ })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /Copy summary text/ }),
    ).toBeTruthy();
  });

  it('keeps a failed report and returns it to Content', async () => {
    signIn();
    const { sent } = mockReports([
      report(1, {
        status: 'failed',
        error:
          "The PDF couldn't be made. Your sections, notes and settings are kept.",
      }),
    ]);
    const { router } = renderApp('/reports/1');
    expect(await screen.findByText("Couldn't make the PDF")).toBeTruthy();
    await userEvent.click(
      screen.getByRole('button', { name: 'Back to Content' }),
    );
    await waitFor(() =>
      expect(router.state.location.search).toEqual({ step: 'content' }),
    );
    expect(sent[0]).toMatchObject({ method: 'PATCH', body: { step: 3 } });
  });

  it('schedules a report for chosen administrators only', async () => {
    signIn();
    const { sent } = mockReports([report(2, { status: 'ready', pages: 9 })]);
    renderApp('/reports');
    await userEvent.click(
      await screen.findByRole('button', { name: /Schedule/ }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Schedule this report',
    });
    await userEvent.click(
      await within(dialog).findByRole('checkbox', { name: 'Jun Abella' }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Save schedule' }),
    );
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toEqual({
      report_id: 2,
      frequency: 'monthly',
      day: 1,
      time: '08:00',
      recipients: [7],
    });
  });

  it('asks before leaving a draft, and deletes it on request', async () => {
    signIn();
    const { sent } = mockReports([report(1)]);
    const { router } = renderApp('/reports/1?step=scope');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Reports' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Keep this draft?',
    });
    await userEvent.click(
      within(dialog).getByRole('button', { name: /Delete draft/ }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/reports'),
    );
    expect(sent.at(-1)).toMatchObject({
      method: 'DELETE',
      path: '/api/v1/admin/reports/1',
    });
  });
});
