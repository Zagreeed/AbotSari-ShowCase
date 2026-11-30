import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  ArrowsClockwiseIcon,
  CalendarBlankIcon,
  CalendarCheckIcon,
  CheckCircleIcon,
  DownloadSimpleIcon,
  FileIcon,
  FilePdfIcon,
  FileTextIcon,
  FilesIcon,
  HourglassMediumIcon,
  ListChecksIcon,
  MapPinIcon,
  NotePencilIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
  UsersIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback, useState } from 'react';

import { Toast } from '@/components/dialogs';
import { IconTile, PriceTag, Skeleton, Sticker } from '@/components/kit';
import { Paging } from '@/components/list';
import { cx } from '@/lib/cx';
import { formatDate, formatTime, plural } from '@/lib/format';

import {
  catalogueQuery,
  createReport,
  draftsQuery,
  generateReport,
  madeQuery,
  type Report,
  type Schedule,
  schedulesQuery,
  type TemplateSpec,
  updateSchedule,
  deleteSchedule,
  downloadReport,
} from './api';
import { ScheduleDialog } from './dialogs';
import {
  audienceLabel,
  Cover,
  readers,
  STEPS,
  stepOf,
  TEMPLATE_NAME,
  when,
} from './shared';

const MONTH = new Intl.DateTimeFormat('en-PH', {
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Manila',
});

/** A first title from the template: "November 2026 network summary". */
export const defaultTitle = (template: string) => {
  const month = MONTH.format(new Date());
  return template === 'money'
    ? `${month} money and credits`
    : template === 'net'
      ? `${month} store network`
      : `${month} network summary`;
};

const span = (r: Report) =>
  r.period ? `${formatDate(r.period.from)} to ${formatDate(r.period.to)}` : '';

/** Reports: how one is made, your drafts, templates, every made report as a file, and schedules. */
export function ReportsPage() {
  const search = useSearch({ from: '/_console/reports/' });
  const navigate = useNavigate({ from: '/reports/' });
  const qc = useQueryClient();
  const catalogue = useQuery(catalogueQuery);
  const drafts = useQuery(draftsQuery);
  const made = useQuery(madeQuery(search.page));
  const schedules = useQuery(schedulesQuery);
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const [starting, setStarting] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);

  const failed = made.data?.items.filter((r) => r.status === 'failed') ?? [];
  const empty =
    made.data?.total === 0 &&
    drafts.data?.total === 0 &&
    schedules.data?.length === 0;
  const fact = !made.data
    ? 'Reports'
    : failed.length
      ? `${plural(failed.length, 'report')} failed to build: ${failed.map((r) => r.title).join(', ')}`
      : empty
        ? 'No reports yet'
        : `${plural(made.data.total, 'report')} made, ${plural(schedules.data?.length ?? 0, 'schedule')}`;

  /** A template card skips step 1: the draft is made now and opens at Scope. */
  const start = async (template: TemplateSpec) => {
    if (template.key === 'blank') {
      void navigate({ to: '/reports/new', search: { template: 'blank' } });
      return;
    }
    setStarting(template.key);
    setProblem(null);
    const result = await createReport(qc, {
      title: defaultTitle(template.key),
      template: template.key as 'exec',
    });
    setStarting(null);
    if (result.ok)
      void navigate({
        to: '/reports/$reportId',
        params: { reportId: String(result.data.id) },
        search: { step: 'scope' },
      });
    else setProblem(result.error.message);
  };

  return (
    <>
      <header className="phead teal">
        <span className="pgi" aria-hidden="true">
          <FileTextIcon size={28} weight="duotone" />
        </span>
        <div>
          <h1>Reports</h1>
          <p>{fact}</p>
        </div>
        <div className="acts">
          <Link to="/reports/new" className="btn pri">
            <PlusIcon size={16} aria-hidden="true" />
            New report
          </Link>
        </div>
      </header>

      <div className="content">
        <section className="road" aria-label="How a report gets made">
          {STEPS.map(([id, label, Glyph, detail], i) => (
            <span key={id} className="contents">
              <Link to="/reports/new" className="rstep">
                <Sticker tone={i === 0 ? 'o' : 'n'}>{i + 1}</Sticker>
                <IconTile
                  icon={Glyph}
                  tone={(['o', 't', 'a', 'i'] as const)[i]}
                />
                <span>
                  <b>{label}</b>
                  <small>{detail}</small>
                </span>
              </Link>
              {i < 3 && (
                <span className="rarrow" aria-hidden="true">
                  <ArrowRightIcon size={16} />
                </span>
              )}
            </span>
          ))}
        </section>

        {problem && (
          <div className="notice n-bad" role="alert">
            <WarningIcon size={18} aria-hidden="true" />
            <div>
              <b>The draft wasn&apos;t made</b>
              <p>{problem}</p>
            </div>
          </div>
        )}

        {drafts.data?.items.map((d) => {
          const at = d.step - 1;
          return (
            <section
              key={d.id}
              className="card draft"
              aria-label={`Draft: ${d.title}`}
            >
              <IconTile icon={NotePencilIcon} tone="a" size="lg" />
              <div className="dt">
                <span className="flex items-center gap-2">
                  <h2 className="h2">{d.title}</h2>
                  <PriceTag kind="wait" icon={NotePencilIcon}>
                    Draft
                  </PriceTag>
                </span>
                <small className="sub">
                  {TEMPLATE_NAME[d.template] ?? d.template}, written for{' '}
                  {readers(d.definition.audience)}. Saved{' '}
                  {formatTime(d.updated_at ?? '')}.
                </small>
                <div className="dprog" aria-label={`Step ${d.step} of 4`}>
                  {STEPS.map(([id, label], i) => (
                    <span
                      key={id}
                      className={i < at ? 'done' : i === at ? 'now' : ''}
                    >
                      {i < at && (
                        <CheckCircleIcon
                          size={13}
                          weight="fill"
                          aria-hidden="true"
                        />
                      )}
                      {label}
                    </span>
                  ))}
                </div>
              </div>
              <Link
                to="/reports/$reportId"
                params={{ reportId: String(d.id) }}
                search={{ step: stepOf(Math.max(2, d.step)) }}
                className="btn pri"
              >
                Continue at {STEPS[Math.max(1, at)]![1]}
                <ArrowRightIcon size={16} aria-hidden="true" />
              </Link>
            </section>
          );
        })}

        <section aria-labelledby="tp">
          <div className="railh">
            <IconTile icon={FilesIcon} tone="o" size="sm" />
            <h2 id="tp" className="h2">
              Start from a template
            </h2>
            <span className="sub">Step 1 is done for you</span>
          </div>
          <div className="tgrid">
            {catalogue.data
              ? catalogue.data.templates.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className={cx('card tcard', t.key === 'blank' && 'blank')}
                    disabled={starting !== null}
                    onClick={() => void start(t)}
                  >
                    <Cover template={t} />
                    <div>
                      <b>{t.name}</b>
                      <small>
                        {t.key === 'blank'
                          ? 'Pick every section yourself'
                          : `For ${t.for}`}
                      </small>
                      {t.key !== 'blank' && (
                        <span className="tags">
                          <PriceTag kind="neu" icon={ListChecksIcon}>
                            {plural(t.sections.length, 'section')}
                          </PriceTag>
                          {t.landscape_pages > 0 && (
                            <PriceTag kind="neu" icon={FileIcon}>
                              {t.landscape_pages} wide
                            </PriceTag>
                          )}
                        </span>
                      )}
                      {starting === t.key && (
                        <small role="status">Making the draft…</small>
                      )}
                    </div>
                  </button>
                ))
              : [0, 1, 2, 3].map((i) => (
                  <div key={i} className="card tcard">
                    <Skeleton width="58px" height={78} />
                    <Skeleton />
                  </div>
                ))}
          </div>
        </section>

        <div className="rgrid">
          <section className="card flush" aria-labelledby="rr">
            <div className="ch">
              <IconTile icon={FilePdfIcon} tone="o" size="sm" />
              <h2 id="rr" className="h2">
                Recent reports
              </h2>
              {made.data && made.data.total > 0 && (
                <span className="sub ml-auto text-[13px] font-[650]">
                  {made.data.items.length} of {made.data.total}
                </span>
              )}
            </div>
            {made.isPending ? (
              <div className="grid gap-3 p-[18px]">
                <Skeleton height={40} />
                <Skeleton height={40} />
              </div>
            ) : made.isError ? (
              <div className="notice n-bad m-[18px]" role="alert">
                <WarningIcon size={18} aria-hidden="true" />
                <div>
                  <b>Reports didn&apos;t load</b>
                  <p>{made.error.message}</p>
                </div>
              </div>
            ) : made.data.total === 0 ? (
              <div className="empty px-6 py-9">
                <IconTile icon={FilePdfIcon} tone="n" size="lg" />
                <p className="h3">No reports yet</p>
                <p>
                  Your first report takes four steps. Start from a template, or
                  press <b>Export this view</b> on any Analytics screen and
                  continue it as a report.
                </p>
                <Link to="/reports/new" className="btn pri">
                  <PlusIcon size={16} aria-hidden="true" />
                  New report
                </Link>
              </div>
            ) : (
              <>
                <div className="rlist">
                  {made.data.items.map((r) => (
                    <MadeRow key={r.id} report={r} onDone={setToast} />
                  ))}
                </div>
                {made.data.lastPage > 1 && (
                  <Paging
                    page={made.data.page}
                    lastPage={made.data.lastPage}
                    shown={made.data.items.length}
                    total={made.data.total}
                    onPage={(page) =>
                      void navigate({
                        search: { page },
                        replace: true,
                        resetScroll: false,
                      })
                    }
                  />
                )}
              </>
            )}
          </section>

          <section className="card" aria-labelledby="sc">
            <div className="dh">
              <IconTile icon={CalendarCheckIcon} tone="t" size="sm" />
              <h2 id="sc" className="h2">
                Scheduled
              </h2>
              <button
                type="button"
                className="btn sec sm ml-auto"
                disabled={
                  !made.data?.items.some((r) => r.status === 'ready') &&
                  !drafts.data?.total
                }
                onClick={() => setScheduling(true)}
              >
                <PlusIcon size={14} aria-hidden="true" />
                Schedule
              </button>
            </div>
            {schedules.data?.length === 0 && (
              <p className="sub">
                Nothing scheduled. A monthly summary on the 1st is a good start.
              </p>
            )}
            {schedules.data?.map((s) => (
              <ScheduleRow key={s.id} schedule={s} onDone={setToast} />
            ))}
          </section>
        </div>
      </div>

      {scheduling && (
        <ScheduleDialog
          reports={[
            ...(drafts.data?.items ?? []),
            ...(made.data?.items.filter((r) => r.status === 'ready') ?? []),
          ]}
          onClose={() => setScheduling(false)}
          onDone={setToast}
        />
      )}
      <Toast message={toast} onDone={clearToast} />
    </>
  );
}

function MadeRow({
  report: r,
  onDone,
}: {
  report: Report;
  onDone: (m: string) => void;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tone =
    r.status === 'failed' ? 'r' : r.status === 'building' ? 'a' : 'o';
  const download = async () => {
    setBusy(true);
    setError(null);
    await downloadReport(r).catch((e: Error) =>
      setError(e.message || "The PDF didn't download."),
    );
    setBusy(false);
  };
  const retry = async () => {
    setBusy(true);
    const result = await generateReport(qc, r.id);
    setBusy(false);
    if (!result.ok) setError(result.error.message);
    else onDone(`Making ${r.title} again.`);
  };
  return (
    <div className="rrow">
      <IconTile icon={FilePdfIcon} tone={tone} />
      <div className="rn min-w-0">
        <Link
          to="/reports/$reportId"
          params={{ reportId: String(r.id) }}
          className="lnk"
        >
          <b>{r.title}</b>
        </Link>
        <span className="rm">
          <span>
            <FilesIcon size={14} aria-hidden="true" />
            {TEMPLATE_NAME[r.template] ?? r.template}
          </span>
          {r.period && (
            <span>
              <CalendarBlankIcon size={14} aria-hidden="true" />
              {span(r)}
            </span>
          )}
          <span>
            <MapPinIcon size={14} aria-hidden="true" />
            {r.definition.area ? 'One area' : 'All areas'}
          </span>
          <span>
            <UsersIcon size={14} aria-hidden="true" />
            {audienceLabel(r.definition.audience)}
          </span>
          {r.scheduled && (
            <span>
              <ArrowsClockwiseIcon size={14} aria-hidden="true" />
              Scheduled
            </span>
          )}
        </span>
        {error && (
          <p className="ferr" role="alert">
            {error}
          </p>
        )}
      </div>
      {r.status === 'ready' ? (
        <PriceTag kind="ok" icon={CheckCircleIcon}>
          Ready
        </PriceTag>
      ) : r.status === 'building' ? (
        <PriceTag kind="wait" icon={HourglassMediumIcon}>
          Building
        </PriceTag>
      ) : (
        <PriceTag kind="bad" icon={WarningIcon}>
          Failed
        </PriceTag>
      )}
      <span className="sub rp">
        {r.pages ? plural(r.pages, 'page') : 'none'}
      </span>
      {r.status === 'ready' ? (
        <button
          type="button"
          className="btn sec sm w"
          disabled={busy}
          onClick={() => void download()}
        >
          <DownloadSimpleIcon size={14} aria-hidden="true" />
          PDF
        </button>
      ) : r.status === 'failed' ? (
        <button
          type="button"
          className="btn sec sm w"
          disabled={busy}
          onClick={() => void retry()}
        >
          <ArrowClockwiseIcon size={14} aria-hidden="true" />
          Retry
        </button>
      ) : (
        <span className="sub w text-[13px]" role="status">
          {r.progress
            ? `Section ${Math.min(r.progress.total, r.progress.done + 1)} of ${r.progress.total}`
            : 'Waiting'}
        </span>
      )}
    </div>
  );
}

function ScheduleRow({
  schedule: s,
  onDone,
}: {
  schedule: Schedule;
  onDone: (m: string) => void;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (what: 'toggle' | 'delete') => {
    setBusy(true);
    setError(null);
    const result =
      what === 'toggle'
        ? await updateSchedule(qc, s.id, { active: !s.active })
        : await deleteSchedule(qc, s.id);
    setBusy(false);
    if (!result.ok) setError(result.error.message);
    else
      onDone(
        what === 'delete'
          ? `Stopped and removed ${s.title}.`
          : s.active
            ? `Paused ${s.title}.`
            : `Resumed ${s.title}.`,
      );
  };
  return (
    <div className="schr">
      <IconTile
        icon={ArrowsClockwiseIcon}
        tone={s.active ? 't' : 'n'}
        size="sm"
      />
      <div className="min-w-0">
        <b>{s.title}</b>
        <small className="sub">
          {TEMPLATE_NAME[s.template] ?? s.template}, the period just ended.{' '}
          {when(s)}, to {s.recipients.map((r) => r.name).join(', ') || 'no one'}
          .
        </small>
        {s.active && s.next_run_at && (
          <small className="sub block">
            Next: {formatTime(s.next_run_at)},{' '}
            {formatDate(s.next_run_at.slice(0, 10))}
          </small>
        )}
      </div>
      {s.active ? (
        <PriceTag kind="ok" icon={CheckCircleIcon}>
          On
        </PriceTag>
      ) : (
        <PriceTag kind="neu" icon={PauseIcon}>
          Paused
        </PriceTag>
      )}
      <span className="acts">
        <button
          type="button"
          className="btn ghost sm"
          disabled={busy}
          onClick={() => void run('toggle')}
        >
          {s.active ? (
            <PauseIcon size={14} aria-hidden="true" />
          ) : (
            <PlayIcon size={14} aria-hidden="true" />
          )}
          {s.active ? 'Pause' : 'Resume'}
        </button>
        <button
          type="button"
          className="btn ghost sm"
          disabled={busy}
          onClick={() => void run('delete')}
        >
          <TrashIcon size={14} aria-hidden="true" />
          Remove
        </button>
      </span>
      {error && (
        <p className="ferr col-span-3" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
