import {
  keepPreviousData,
  queryOptions,
  type QueryClient,
} from '@tanstack/react-query';

import type { components, paths } from '@/generated/api';
import { api, call } from '@/lib/api-client';
import { send } from '@/lib/send';

type Schemas = components['schemas'];
export type Report = Schemas['AdminReportResource'];
export type Definition = Report['definition'];
export type ReportSection = Definition['sections'][number];
export type Schedule = Schemas['AdminReportScheduleResource'];
export type Pin = Schemas['AdminReportPinResource'];
export type NewReport = Omit<Schemas['CreateReportRequest'], 'Idempotency-Key'>;
export type NewSchedule = Omit<
  Schemas['SaveReportScheduleRequest'],
  'Idempotency-Key'
>;
export type NewPin = Omit<Schemas['SaveReportPinRequest'], 'Idempotency-Key'>;

type CatalogueBody =
  paths['/admin/reports/catalogue']['get']['responses'][200]['content']['application/json'];
export type Catalogue = CatalogueBody['data'];
export type SectionSpec = Catalogue['sections'][number];
export type TemplateSpec = Catalogue['templates'][number];

type PreviewBody =
  paths['/admin/reports/{report}/preview']['get']['responses'][200]['content']['application/json'];
export type Preview = PreviewBody['data'];

/** The sections and templates the server knows. They change only with a deploy. */
export const catalogueQuery = queryOptions({
  queryKey: ['reports', 'catalogue'],
  queryFn: () =>
    call(api().GET('/admin/reports/catalogue')).then((b) => b.data),
  staleTime: Infinity,
});

export const DRAFTS_SHOWN = 5;
export const MADE_PER_PAGE = 8;

export const draftsQuery = queryOptions({
  queryKey: ['reports', 'list', 'draft'],
  queryFn: () =>
    call(
      api().GET('/admin/reports', {
        params: { query: { status: 'draft', per_page: DRAFTS_SHOWN } },
      }),
    ).then((b) => ({ items: b.data as Report[], total: b.meta.total })),
});

/** Built, building and failed reports from every administrator. Polls while any is building. */
export const madeQuery = (page: number) =>
  queryOptions({
    queryKey: ['reports', 'list', 'made', page],
    queryFn: () =>
      call(
        api().GET('/admin/reports', {
          params: { query: { status: 'made', page, per_page: MADE_PER_PAGE } },
        }),
      ).then((b) => ({
        items: b.data as Report[],
        page: b.meta.current_page,
        lastPage: b.meta.last_page,
        total: b.meta.total,
      })),
    placeholderData: keepPreviousData,
    refetchInterval: (q) =>
      q.state.data?.items.some((r) => r.status === 'building') ? 3000 : false,
  });

/** One report. While it builds, its progress is polled every 1.5 s. */
export const reportQuery = (id: number) =>
  queryOptions({
    queryKey: ['reports', 'one', id],
    queryFn: () =>
      call(
        api().GET('/admin/reports/{report}', {
          params: { path: { report: id } },
        }),
      ).then((b) => b.data as Report),
    refetchInterval: (q) =>
      q.state.data?.status === 'building' ? 1500 : false,
  });

/**
 * The draft's pages as they will print. Keyed by `stamp` (the saved settings) so it refetches
 * only after a save lands, never on every keystroke.
 */
export const previewQuery = (id: number, stamp: string) =>
  queryOptions({
    queryKey: ['reports', 'preview', id, stamp],
    queryFn: () =>
      call(
        api().GET('/admin/reports/{report}/preview', {
          params: { path: { report: id } },
        }),
      ).then((b) => b.data),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

export const schedulesQuery = queryOptions({
  queryKey: ['reports', 'schedules'],
  queryFn: () =>
    call(api().GET('/admin/report-schedules')).then(
      (b) => b.data as Schedule[],
    ),
});

export const recipientsQuery = queryOptions({
  queryKey: ['reports', 'recipients'],
  queryFn: () =>
    call(api().GET('/admin/report-schedules/recipients')).then((b) => b.data),
  staleTime: 5 * 60_000,
});

export const pinsQuery = queryOptions({
  queryKey: ['reports', 'pins'],
  queryFn: () =>
    call(api().GET('/admin/report-pins')).then((b) => b.data as Pin[]),
});

const header = (key: string) => ({ 'Idempotency-Key': key });

/** A new draft. A lost answer can't be matched to a row, so it stays "unknown" and the admin checks Reports. */
export async function createReport(qc: QueryClient, body: NewReport) {
  const result = await send(`report:new:${body.template}`, (key) =>
    call(
      api().POST('/admin/reports', {
        params: { header: header(key) },
        body: body as Schemas['CreateReportRequest'],
      }),
    ).then((b) => b.data as Report),
  );
  if (result.ok) void qc.invalidateQueries({ queryKey: ['reports', 'list'] });
  return result;
}

/** Saves the draft whole. The same settings sent twice change nothing, so it takes no key. */
export async function saveReport(
  qc: QueryClient,
  id: number,
  body: { title?: string; step?: number; definition?: Definition },
) {
  const result = await send(`report:${id}:save`, () =>
    call(
      api().PATCH('/admin/reports/{report}', {
        params: { path: { report: id } },
        body: body as Schemas['UpdateReportRequest'],
      }),
    ).then((b) => b.data as Report),
  );
  if (result.ok) qc.setQueryData(reportQuery(id).queryKey, result.data);
  return result;
}

export async function deleteReport(qc: QueryClient, id: number) {
  const result = await send(`report:${id}:delete`, () =>
    call(
      api().DELETE('/admin/reports/{report}', {
        params: { path: { report: id } },
      }),
    ).then(() => true as const),
  );
  if (result.ok) {
    qc.removeQueries({ queryKey: ['reports', 'one', id] });
    void qc.invalidateQueries({ queryKey: ['reports', 'list'] });
  }
  return result;
}

/** Starts the PDF (or retries a failed one). A lost answer is checked against the report's status. */
export async function generateReport(qc: QueryClient, id: number) {
  const result = await send(
    `report:${id}:generate`,
    (key) =>
      call(
        api().POST('/admin/reports/{report}/generate', {
          params: { path: { report: id }, header: header(key) },
          body: {} as Schemas['AdminMutationRequest'],
        }),
      ).then((b) => b.data as Report),
    async () => {
      const fresh = await qc.fetchQuery({ ...reportQuery(id), staleTime: 0 });
      return fresh.status === 'building' || fresh.status === 'ready'
        ? fresh
        : undefined;
    },
  );
  if (result.ok) {
    qc.setQueryData(reportQuery(id).queryKey, result.data);
    void qc.invalidateQueries({ queryKey: ['reports', 'list'] });
  }
  return result;
}

/** The PDF, fetched with the bearer token (a plain link can't send it) and saved by the browser. */
export async function downloadReport(report: Pick<Report, 'id' | 'title'>) {
  const blob = await call<Blob>(
    api().GET('/admin/reports/{report}/pdf', {
      params: { path: { report: report.id } },
      parseAs: 'blob',
    }),
  );
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = `${report.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'report'}.pdf`;
  link.click();
  URL.revokeObjectURL(href);
}

export async function createSchedule(qc: QueryClient, body: NewSchedule) {
  const result = await send(`report:${body.report_id}:schedule`, (key) =>
    call(
      api().POST('/admin/report-schedules', {
        params: { header: header(key) },
        body: body as Schemas['SaveReportScheduleRequest'],
      }),
    ).then((b) => b.data as Schedule),
  );
  if (result.ok)
    void qc.invalidateQueries({ queryKey: ['reports', 'schedules'] });
  return result;
}

export async function updateSchedule(
  qc: QueryClient,
  id: number,
  body: Partial<Omit<NewSchedule, 'report_id'>> & { active?: boolean },
) {
  const result = await send(`schedule:${id}:edit`, () =>
    call(
      api().PATCH('/admin/report-schedules/{schedule}', {
        params: { path: { schedule: id } },
        body: body as Schemas['SaveReportScheduleRequest'],
      }),
    ).then((b) => b.data as Schedule),
  );
  if (result.ok)
    void qc.invalidateQueries({ queryKey: ['reports', 'schedules'] });
  return result;
}

export async function deleteSchedule(qc: QueryClient, id: number) {
  const result = await send(`schedule:${id}:delete`, () =>
    call(
      api().DELETE('/admin/report-schedules/{schedule}', {
        params: { path: { schedule: id } },
      }),
    ).then(() => true as const),
  );
  if (result.ok)
    void qc.invalidateQueries({ queryKey: ['reports', 'schedules'] });
  return result;
}

export async function pinView(qc: QueryClient, body: NewPin) {
  const result = await send(`pin:${body.section}:${body.label}`, (key) =>
    call(
      api().POST('/admin/report-pins', {
        params: { header: header(key) },
        body: body as Schemas['SaveReportPinRequest'],
      }),
    ).then((b) => b.data as Pin),
  );
  if (result.ok) void qc.invalidateQueries({ queryKey: ['reports', 'pins'] });
  return result;
}

export async function unpinView(qc: QueryClient, id: number) {
  const result = await send(`pin:${id}:delete`, () =>
    call(
      api().DELETE('/admin/report-pins/{pin}', {
        params: { path: { pin: id } },
      }),
    ).then(() => true as const),
  );
  if (result.ok) void qc.invalidateQueries({ queryKey: ['reports', 'pins'] });
  return result;
}
