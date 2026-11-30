import {
  ArrowClockwiseIcon,
  ArrowLeftIcon,
  CalendarBlankIcon,
  CalendarCheckIcon,
  CheckIcon,
  CopyIcon,
  DotsSixVerticalIcon,
  DownloadSimpleIcon,
  EyeIcon,
  FilePdfIcon,
  FilesIcon,
  HandshakeIcon,
  ListChecksIcon,
  LockIcon,
  MagnifyingGlassIcon,
  MapPinAreaIcon,
  PresentationChartIcon,
  PushPinIcon,
  UsersIcon,
  UsersThreeIcon,
  WarningIcon,
  WarningOctagonIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Link,
  useNavigate,
  useParams,
  useSearch,
} from '@tanstack/react-router';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  Button,
  Checkbox,
  GridList,
  GridListItem,
  Radio,
  RadioGroup,
  useDragAndDrop,
} from 'react-aria-components';

import { Toast } from '@/components/dialogs';
import { IconTile, PriceTag, Skeleton, Stamp } from '@/components/kit';
import { areasQuery, placesQuery } from '@/features/analytics/scope';
import type { ApiError } from '@/lib/api-error';
import { cx } from '@/lib/cx';
import { formatDate, formatTime, manilaToday, plural } from '@/lib/format';

import {
  catalogueQuery,
  type Catalogue,
  type Definition,
  downloadReport,
  generateReport,
  type Pin,
  pinsQuery,
  previewQuery,
  type Report,
  reportQuery,
  type ReportSection,
  saveReport,
} from './api';
import { DiscardDialog, NoteSheet, ScheduleDialog } from './dialogs';
import {
  AUDIENCE,
  type Audience,
  audienceLabel,
  BuilderHead,
  readers,
  BuilderTop,
  iconOf,
  Pending,
  PRESET_LABEL,
  PreviewFrame,
  sectionAllowed,
  type BuilderStep,
  stepIndex,
  stepOf,
  TEMPLATE_NAME,
} from './shared';

const AUDIENCE_ICON = {
  internal: UsersThreeIcon,
  partner: HandshakeIcon,
  investor: PresentationChartIcon,
};

/** A pinned view as a section: its filters, its label, and a finding's note. */
export const pinSection = (pin: Pin): ReportSection => {
  const note =
    pin.note && (pin.note.headline || pin.note.why || pin.note.recommendation)
      ? pin.note
      : null;
  return {
    key: pin.section,
    on: true,
    format: null,
    label: pin.label,
    scope: pin.scope,
    note: pin.finding ? null : note,
    finding_notes:
      pin.finding && note ? [{ finding: pin.finding, ...note }] : [],
  };
};

/** The builder for one report: Scope, Content and Review while it's a draft; progress, the file or the failure after. */
export function ReportBuilder() {
  const { reportId } = useParams({ from: '/_console/reports/$reportId' });
  const id = Number(reportId);
  const report = useQuery(reportQuery(id));
  const catalogue = useQuery(catalogueQuery);

  if (report.isError)
    return (
      <div className="content">
        <div className="notice n-bad" role="alert">
          <WarningIcon size={18} aria-hidden="true" />
          <div>
            <b>This report didn&apos;t load</b>
            <p>
              {(report.error as ApiError).status === 403 ||
              (report.error as ApiError).status === 404
                ? 'It may be another administrator’s draft, or it was deleted.'
                : report.error.message}
            </p>
            <Link to="/reports" className="lnk">
              Back to Reports
            </Link>
          </div>
        </div>
      </div>
    );
  if (!report.data || !catalogue.data)
    return (
      <div className="content">
        <Skeleton height={68} />
        <Skeleton height={300} />
      </div>
    );
  if (report.data.status === 'draft')
    return (
      <Editor
        key={report.data.id}
        report={report.data}
        catalogue={catalogue.data}
      />
    );
  return <Made report={report.data} />;
}

/** The draft being edited. Every change saves itself shortly after; changing step saves at once. */
function Editor({
  report,
  catalogue,
}: {
  report: Report;
  catalogue: Catalogue;
}) {
  const search = useSearch({ from: '/_console/reports/$reportId' });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const step: BuilderStep = search.step ?? stepOf(Math.max(2, report.step));
  const [def, setDef] = useState<Definition>(report.definition);
  const [title, setTitle] = useState(report.title);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const latest = useRef({ def, title });
  useEffect(() => {
    latest.current = { def, title };
  }, [def, title]);

  const edit = (next: Definition) => {
    setDef(next);
    setDirty(true);
  };
  const flush = useCallback(
    async (extra: { step?: number } = {}) => {
      setSaving(true);
      const result = await saveReport(qc, report.id, {
        title: latest.current.title.trim() || report.title,
        definition: latest.current.def,
        ...extra,
      });
      setSaving(false);
      if (result.ok) {
        setDirty(false);
        setProblem(null);
        return true;
      }
      setProblem(
        result.error.status === 422
          ? `Not saved: ${result.error.message}`
          : result.unknown
            ? 'Not saved yet: no answer came back. Your changes are still here; they save again on your next change.'
            : result.error.message,
      );
      return false;
    },
    [qc, report.id, report.title],
  );

  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => void flush(), 1200);
    return () => clearTimeout(timer);
  }, [dirty, def, title, flush]);

  const goTo = async (next: BuilderStep) => {
    if (!(await flush({ step: stepIndex(next) + 1 }))) return;
    void navigate({
      to: '/reports/$reportId',
      params: { reportId: String(report.id) },
      search: { step: next },
    });
  };
  const at = stepIndex(step);
  const included = def.sections.filter((s) => s.on);
  const crumb = `${TEMPLATE_NAME[report.template] ?? report.template}, ${audienceLabel(def.audience)}`;
  const fact =
    step === 'scope'
      ? def.audience === 'internal'
        ? 'Internal: names and the audit extract stay in'
        : def.audience === 'partner'
          ? 'Written for partners: no personal names or contact details'
          : 'Written for investors: totals only, no store names'
      : step === 'content'
        ? `${included.length} of ${def.sections.length} sections on`
        : 'Read every page before you make the PDF';

  return (
    <>
      <BuilderTop
        step={at}
        report={report}
        saving={saving || dirty}
        onLeave={() => setLeaving(true)}
        onStep={(s) => void goTo(s)}
        onBack={at > 1 ? () => void goTo(stepOf(at)) : undefined}
        onNext={at < 3 ? () => void goTo(stepOf(at + 2)) : undefined}
      />
      <BuilderHead
        title={title || 'Untitled report'}
        fact={fact}
        crumb={crumb}
      />
      {problem && (
        <div className="notice n-bad mx-7 mt-4" role="alert">
          <WarningIcon size={18} aria-hidden="true" />
          <div>
            <p>{problem}</p>
          </div>
        </div>
      )}
      {step === 'review' ? (
        <ReviewStep
          report={report}
          def={def}
          catalogue={catalogue}
          pending={dirty || saving}
          onStep={(s) => void goTo(s)}
        />
      ) : step === 'content' ? (
        <ContentStep
          report={report}
          def={def}
          edit={edit}
          catalogue={catalogue}
          pending={dirty || saving}
        />
      ) : (
        <ScopeStep
          def={def}
          edit={edit}
          catalogue={catalogue}
          title={title}
          setTitle={(t) => {
            setTitle(t);
            setDirty(true);
          }}
        />
      )}
      {leaving && (
        <DiscardDialog
          report={{ ...report, step: at + 1 }}
          onStay={() => setLeaving(false)}
          onLeave={() => {
            setLeaving(false);
            void (dirty ? flush() : Promise.resolve()).then(() =>
              navigate({ to: '/reports' }),
            );
          }}
        />
      )}
    </>
  );
}

// ---- Step 2: Scope ----------------------------------------------------

function ScopeStep({
  def,
  edit,
  catalogue,
  title,
  setTitle,
}: {
  def: Definition;
  edit: (d: Definition) => void;
  catalogue: Catalogue;
  title: string;
  setTitle: (t: string) => void;
}) {
  const today = manilaToday();
  const [dropped, setDropped] = useState<string[]>([]);
  const setAudience = (audience: Audience) => {
    const off: string[] = [];
    const sections = def.sections.map((s) => {
      const spec = catalogue.sections.find((c) => c.key === s.key);
      if (s.on && !sectionAllowed(spec, audience)) {
        off.push(spec?.title ?? s.key);
        return { ...s, on: false };
      }
      return s;
    });
    setDropped(off);
    edit({
      ...def,
      audience,
      sections,
      show_store_names: audience === 'investor' ? false : def.show_store_names,
    });
  };
  const custom = def.period.preset === 'custom';
  const rangeError =
    custom &&
    def.period.from &&
    def.period.to &&
    def.period.to < def.period.from
      ? 'The end must be on or after the start.'
      : null;

  return (
    <div className="content grid-cols-2 items-start max-[1279px]:grid-cols-1">
      <div className="grid gap-4">
        <section className="card grid gap-3" aria-labelledby="t0">
          <div className="dh m-0">
            <IconTile icon={FilesIcon} tone="o" size="sm" />
            <h2 id="t0" className="h2">
              Title
            </h2>
          </div>
          <label className="fld">
            <span className="lab">Report title</span>
            <input
              className="inp"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        </section>
        <section className="card grid gap-3" aria-labelledby="t1">
          <div className="dh m-0">
            <IconTile icon={CalendarBlankIcon} tone="o" size="sm" />
            <h2 id="t1" className="h2">
              Period
            </h2>
          </div>
          <RadioGroup
            className="seg"
            orientation="horizontal"
            aria-labelledby="t1"
            value={def.period.preset === 'last_week' ? null : def.period.preset}
            onChange={(preset) =>
              edit({
                ...def,
                period:
                  preset === 'custom'
                    ? {
                        preset,
                        from: def.period.from ?? addMonths(today, -1),
                        to: def.period.to ?? today,
                      }
                    : { preset, from: null, to: null },
              })
            }
          >
            {(
              ['this_month', 'last_month', 'last_quarter', 'custom'] as const
            ).map((p) => (
              <Radio key={p} value={p}>
                {PRESET_LABEL[p]}
              </Radio>
            ))}
          </RadioGroup>
          {custom && (
            <div className="daypick">
              <label className="fld">
                <span className="lab">From</span>
                <input
                  className="inp"
                  type="date"
                  max={today}
                  value={def.period.from ?? ''}
                  onChange={(e) =>
                    edit({
                      ...def,
                      period: { ...def.period, from: e.target.value || null },
                    })
                  }
                />
              </label>
              <label className="fld">
                <span className="lab">To</span>
                <input
                  className="inp"
                  type="date"
                  max={today}
                  value={def.period.to ?? ''}
                  onChange={(e) =>
                    edit({
                      ...def,
                      period: { ...def.period, to: e.target.value || null },
                    })
                  }
                />
              </label>
            </div>
          )}
          {rangeError && (
            <p className="ferr" role="alert">
              {rangeError}
            </p>
          )}
          <p className="help">
            {custom
              ? 'Up to 366 days, ending today at the latest.'
              : 'Worked out when the PDF is made, in Philippine days.'}
          </p>
          <Checkbox
            className="ck"
            isSelected={def.compare}
            onChange={(compare) => edit({ ...def, compare })}
          >
            <span className="box" aria-hidden="true">
              <CheckIcon size={14} weight="bold" />
            </span>
            Compare with the same number of days just before
          </Checkbox>
        </section>
        <section className="card grid gap-3" aria-labelledby="t3">
          <div className="dh m-0">
            <IconTile icon={UsersIcon} tone="t" size="sm" />
            <h2 id="t3" className="h2">
              Who reads it
            </h2>
          </div>
          <RadioGroup
            aria-labelledby="t3"
            className="audg"
            value={def.audience}
            onChange={(a) => setAudience(a as Audience)}
          >
            {(Object.keys(AUDIENCE) as Audience[]).map((a) => {
              const Glyph = AUDIENCE_ICON[a];
              return (
                <Radio key={a} value={a} className="aud">
                  {({ isSelected }) => (
                    <>
                      <IconTile icon={Glyph} tone={isSelected ? 't' : 'n'} />
                      <b>{AUDIENCE[a][0]}</b>
                      <small>{AUDIENCE[a][1]}</small>
                    </>
                  )}
                </Radio>
              );
            })}
          </RadioGroup>
          {dropped.length > 0 && (
            <div className="notice n-neu" role="status">
              <LockIcon size={18} aria-hidden="true" />
              <div>
                <p>
                  Turned off for {readers(def.audience)}: {dropped.join(', ')}.
                </p>
              </div>
            </div>
          )}
          <p className="help">
            <LockIcon size={14} aria-hidden="true" /> Personal names and contact
            details never print outside the internal audit extract.
          </p>
          <Checkbox
            className="ck"
            isSelected={def.show_store_names}
            isDisabled={def.audience === 'investor'}
            onChange={(show_store_names) => edit({ ...def, show_store_names })}
          >
            <span className="box" aria-hidden="true">
              <CheckIcon size={14} weight="bold" />
            </span>
            Show store names
            {def.audience === 'investor' && (
              <PriceTag kind="neu" icon={LockIcon}>
                Off for investors
              </PriceTag>
            )}
          </Checkbox>
          <Checkbox
            className="ck"
            isSelected={def.confidential}
            onChange={(confidential) => edit({ ...def, confidential })}
          >
            <span className="box" aria-hidden="true">
              <CheckIcon size={14} weight="bold" />
            </span>
            Mark every page Confidential
          </Checkbox>
        </section>
      </div>
      <AreaPicker def={def} edit={edit} />
    </div>
  );
}

const addMonths = (date: string, months: number) => {
  const d = new Date(`${date}T12:00:00+08:00`);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
};

/** The whole network, or one place at any level, found by name. */
function AreaPicker({
  def,
  edit,
}: {
  def: Definition;
  edit: (d: Definition) => void;
}) {
  const [query, setQuery] = useState('');
  const term = query.trim();
  const found = useQuery({
    ...placesQuery({ search: term }),
    enabled: term.length >= 2,
  });
  const today = manilaToday();
  const picked = useQuery({
    ...areasQuery({
      from: today,
      to: today,
      level: def.area?.level as 'region',
      area: def.area?.code,
    }),
    enabled: Boolean(def.area),
  });
  const name = picked.data?.scope.path
    .map((p) => p.name)
    .reverse()
    .join(', ');
  return (
    <section className="card grid gap-3" aria-labelledby="t2">
      <div className="dh m-0">
        <IconTile icon={MapPinAreaIcon} tone="t" size="sm" />
        <h2 id="t2" className="h2">
          Areas
        </h2>
      </div>
      <div className="filters">
        <button
          type="button"
          className={cx('fchip', !def.area && 'on')}
          aria-pressed={!def.area}
          onClick={() => edit({ ...def, area: null })}
        >
          {!def.area && <CheckIcon size={14} aria-hidden="true" />}
          Whole network
        </button>
        {def.area && (
          <span className="fchip on">
            <CheckIcon size={14} aria-hidden="true" />
            {name ?? 'Loading the place…'}
            <button
              type="button"
              className="xbtn h-6 w-6"
              aria-label="Back to the whole network"
              onClick={() => edit({ ...def, area: null })}
            >
              <XIcon size={12} aria-hidden="true" />
            </button>
          </span>
        )}
      </div>
      <label className="fld">
        <span className="lab">Find a region, province, city or barangay</span>
        <span className="relative">
          <MagnifyingGlassIcon
            size={16}
            className="text-sub absolute top-1/2 left-3 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            className="inp pl-9"
            value={query}
            placeholder="For example, Lahug or Cebu"
            onChange={(e) => setQuery(e.target.value)}
          />
        </span>
      </label>
      {term.length >= 2 && (
        <div className="placeres" role="list" aria-label="Places found">
          {found.isPending ? (
            <Skeleton height={34} />
          ) : found.data?.length ? (
            found.data.map((p) => (
              <button
                key={p.code}
                type="button"
                role="listitem"
                onClick={() => {
                  edit({ ...def, area: { level: p.level, code: p.code } });
                  setQuery('');
                }}
              >
                <span>
                  {p.name}
                  <small className="block">{p.path || 'Philippines'}</small>
                </span>
                <small>{plural(p.stores, 'store')}</small>
              </button>
            ))
          ) : (
            <p className="sub">No place by that name.</p>
          )}
        </div>
      )}
      <p className="help">
        The PDF covers stores in this place: its map shows the places one level
        down, ranked by bookings.
      </p>
    </section>
  );
}

// ---- Step 3: Content --------------------------------------------------

function ContentStep({
  report,
  def,
  edit,
  catalogue,
  pending,
}: {
  report: Report;
  def: Definition;
  edit: (d: Definition) => void;
  catalogue: Catalogue;
  pending: boolean;
}) {
  const pins = useQuery(pinsQuery);
  const [noting, setNoting] = useState<number | null>(null);
  const spec = (key: string) => catalogue.sections.find((s) => s.key === key);
  const items = def.sections.map((s, i) => ({ id: String(i), section: s }));
  const setSections = (sections: ReportSection[]) => edit({ ...def, sections });
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((key) => ({ 'text/plain': String(key) })),
    onReorder: (e) => {
      const moving = [...e.keys].map(Number);
      const target = Number(e.target.key);
      const kept = def.sections.filter((_, i) => !moving.includes(i));
      const moved = moving.map((i) => def.sections[i]!);
      let at = kept.indexOf(def.sections[target]!);
      if (e.target.dropPosition === 'after') at += 1;
      setSections([...kept.slice(0, at), ...moved, ...kept.slice(at)]);
    },
  });
  const missing = catalogue.sections.filter(
    (c) => !def.sections.some((s) => s.key === c.key && !s.label),
  );
  const on = def.sections.filter((s) => s.on).length;

  return (
    <div className="content bgrid">
      <div className="grid gap-2">
        <div className="railh">
          <IconTile icon={ListChecksIcon} tone="a" size="sm" />
          <h2 className="h2">Sections</h2>
          <span className="sub">
            {on} of {def.sections.length} on. Drag the handle (or press it, then
            the arrow keys) to reorder.
          </span>
        </div>
        <GridList
          aria-label="Report sections"
          className="slist"
          items={items}
          dragAndDropHooks={dragAndDropHooks}
        >
          {(item) => {
            const i = Number(item.id);
            const s = item.section;
            const c = spec(s.key);
            const allowed = sectionAllowed(c, def.audience);
            const Glyph = iconOf(c?.icon ?? 'file-text');
            const title = s.label
              ? `${c?.title}: ${s.label}`
              : (c?.title ?? s.key);
            return (
              <GridListItem
                id={item.id}
                textValue={title}
                className={cx('srow2', !s.on && 'off')}
              >
                <Button
                  slot="drag"
                  className="drag"
                  aria-label={`Move ${title}`}
                >
                  <DotsSixVerticalIcon size={18} aria-hidden="true" />
                </Button>
                <Checkbox
                  className="ck"
                  aria-label={`Include ${title}`}
                  isSelected={s.on && allowed}
                  isDisabled={!allowed}
                  onChange={(v) =>
                    setSections(
                      def.sections.map((x, j) =>
                        j === i ? { ...x, on: v } : x,
                      ),
                    )
                  }
                >
                  <span className="box" aria-hidden="true">
                    <CheckIcon size={14} weight="bold" />
                  </span>
                </Checkbox>
                <IconTile
                  icon={Glyph}
                  tone={s.on && allowed ? 'o' : 'n'}
                  size="sm"
                />
                <div className="grow">
                  <span className="st">
                    {title}
                    {c?.orientation === 'landscape' && (
                      <span className="wide-tag">Wide page</span>
                    )}
                  </span>
                  <small>
                    {c?.summary}
                    {s.format && s.format !== 'both'
                      ? `. Shown as a ${s.format}`
                      : ''}
                    {s.scope ? '. Its own filters, from Analytics' : ''}
                  </small>
                </div>
                {!allowed && (
                  <PriceTag kind="neu" icon={LockIcon}>
                    Not for {readers(def.audience)}
                  </PriceTag>
                )}
                {(s.note || s.finding_notes.length > 0) && (
                  <PriceTag kind="ok" icon={PushPinIcon}>
                    {s.note ? 'Note' : plural(s.finding_notes.length, 'note')}
                  </PriceTag>
                )}
                <span className="fmt">
                  {c && (c.formats.length > 0 || s.key !== 'cover') && (
                    <button
                      type="button"
                      className="btn sec sm"
                      onClick={() => setNoting(i)}
                    >
                      Edit
                    </button>
                  )}
                  {(s.label ||
                    def.sections.filter((x) => x.key === s.key).length > 1) && (
                    <button
                      type="button"
                      className="xbtn"
                      aria-label={`Remove ${title}`}
                      onClick={() =>
                        setSections(def.sections.filter((_, j) => j !== i))
                      }
                    >
                      <XIcon size={14} aria-hidden="true" />
                    </button>
                  )}
                </span>
              </GridListItem>
            );
          }}
        </GridList>
        <div className="grid grid-cols-2 gap-2">
          <label className="fld">
            <span className="lab">Add a section</span>
            <select
              className="inp"
              value=""
              onChange={(e) => {
                const key = e.target.value;
                if (key)
                  setSections([
                    ...def.sections,
                    {
                      key,
                      on: true,
                      format: null,
                      label: null,
                      note: null,
                      finding_notes: [],
                      scope: null,
                    },
                  ]);
              }}
            >
              <option value="">
                {missing.length ? 'Pick one…' : 'Every section is in'}
              </option>
              {missing.map((m) => (
                <option
                  key={m.key}
                  value={m.key}
                  disabled={!sectionAllowed(m, def.audience)}
                >
                  {m.title}
                  {m.orientation === 'landscape' ? ' (wide page)' : ''}
                  {sectionAllowed(m, def.audience) ? '' : ' (internal only)'}
                </option>
              ))}
            </select>
          </label>
          <label className="fld">
            <span className="lab">Add a view pinned in Analytics</span>
            <select
              className="inp"
              value=""
              disabled={!pins.data?.length}
              onChange={(e) => {
                const pin = pins.data?.find(
                  (p) => String(p.id) === e.target.value,
                );
                if (pin) setSections([...def.sections, pinSection(pin)]);
              }}
            >
              <option value="">
                {pins.data?.length
                  ? `${plural(pins.data.length, 'pinned view')}…`
                  : 'Nothing pinned yet'}
              </option>
              {pins.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {spec(p.section)?.title}: {p.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <LivePreview report={report} pending={pending} />
      {noting !== null &&
        def.sections[noting] &&
        spec(def.sections[noting]!.key) && (
          <NoteSheet
            section={def.sections[noting]!}
            spec={spec(def.sections[noting]!.key)!}
            audience={def.audience}
            onClose={() => setNoting(null)}
            onSave={(next) => {
              setSections(
                def.sections.map((x, j) => (j === noting ? next : x)),
              );
              setNoting(null);
            }}
          />
        )}
    </div>
  );
}

/** The first pages of the draft as it was last saved, small. */
function LivePreview({
  report,
  pending,
}: {
  report: Report;
  pending: boolean;
}) {
  const preview = useQuery(previewQuery(report.id, report.updated_at ?? ''));
  const wide =
    preview.data?.pages.filter((p) => p.orientation === 'landscape').length ??
    0;
  return (
    <section
      className="card prevcol"
      aria-labelledby="pv"
      aria-busy={preview.isFetching || pending}
    >
      <div className="dh">
        <IconTile icon={EyeIcon} tone="t" size="sm" />
        <h2 className="h2" id="pv">
          Live preview
        </h2>
        <span className="sub ml-auto text-[13px] font-[650]">
          {preview.data
            ? `${plural(preview.data.pages.length, 'page')}, ${wide} wide`
            : ''}
        </span>
      </div>
      {preview.isError ? (
        <p className="ferr" role="alert">
          The preview didn&apos;t load: {preview.error.message}
        </p>
      ) : !preview.data ? (
        <div className="pthumbs">
          <Skeleton height={190} />
          <Skeleton height={190} />
        </div>
      ) : (
        <div
          className={cx(
            'pthumbs',
            (pending || preview.isFetching) && 'opacity-60',
          )}
        >
          {preview.data.pages.slice(0, 6).map((p) => (
            <div key={p.n} className="pgthumb">
              <PreviewFrame
                html={preview.data.html}
                n={p.n}
                orientation={p.orientation}
                width={p.orientation === 'landscape' ? 138 : 134}
                title={`Page ${p.n}: ${p.title}`}
              />
              {p.n}. {p.title}
            </div>
          ))}
        </div>
      )}
      {preview.data && preview.data.pages.length > 6 && (
        <p className="help mt-3">The rest are in Review, page by page.</p>
      )}
    </section>
  );
}

// ---- Step 4: Review ---------------------------------------------------

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(600);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(
      ([entry]) => entry && setWidth(Math.floor(entry.contentRect.width)),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function ReviewStep({
  report,
  def,
  catalogue,
  pending,
  onStep,
}: {
  report: Report;
  def: Definition;
  catalogue: Catalogue;
  pending: boolean;
  onStep: (s: BuilderStep) => void;
}) {
  const qc = useQueryClient();
  const preview = useQuery(previewQuery(report.id, report.updated_at ?? ''));
  const [page, setPage] = useState(1);
  const [ref, width] = useWidth<HTMLDivElement>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const current =
    preview.data?.pages.find((p) => p.n === page) ?? preview.data?.pages[0];
  const on = def.sections.filter((s) => s.on);
  const pages = preview.data?.pages.length ?? 0;
  const period = preview.data?.period;
  const generate = async () => {
    setBusy(true);
    setProblem(null);
    const result = await generateReport(qc, report.id);
    setBusy(false);
    if (!result.ok)
      setProblem(
        result.unknown
          ? 'No answer came back, and the report isn’t building. Try again.'
          : result.error.message,
      );
  };
  const check = (
    Glyph: typeof FilesIcon,
    label: string,
    value: string,
    to: BuilderStep,
  ) => (
    <div className="ckr">
      <Glyph size={16} aria-hidden="true" />
      <span>
        <small>{label}</small>
        <b>{value}</b>
      </span>
      <button type="button" className="lnk" onClick={() => onStep(to)}>
        Edit
      </button>
    </div>
  );
  return (
    <div className="content revgrid">
      <nav className="card plist" aria-label="Pages">
        <div className="dh">
          <IconTile icon={FilesIcon} tone="n" size="sm" />
          <h2 className="h2">Pages</h2>
        </div>
        {preview.data?.pages.map((p) => (
          <button
            key={p.n}
            type="button"
            aria-current={p.n === (current?.n ?? 1) ? 'page' : undefined}
            onClick={() => setPage(p.n)}
          >
            <span className="num">{p.n}</span>
            {p.title}
            {p.orientation === 'landscape' && (
              <span className="wide-tag ml-auto">Wide</span>
            )}
          </button>
        ))}
      </nav>
      <div
        ref={ref}
        className="bigwrap"
        aria-busy={preview.isFetching || pending}
      >
        {preview.isError ? (
          <p className="ferr" role="alert">
            The pages didn&apos;t load: {preview.error.message}
          </p>
        ) : !preview.data || !current ? (
          <Pending>Laying out the pages…</Pending>
        ) : (
          <>
            <PreviewFrame
              html={preview.data.html}
              n={current.n}
              orientation={current.orientation}
              width={Math.min(
                width,
                current.orientation === 'landscape' ? 900 : 640,
              )}
              title={`Page ${current.n} of ${pages}: ${current.title}`}
            />
            <span className="sub text-[13px] font-[650]">
              Page {current.n} of {pages},{' '}
              {current.orientation === 'landscape'
                ? 'A4 landscape'
                : 'A4 portrait'}
            </span>
          </>
        )}
      </div>
      <aside className="card grid gap-3">
        <div className="dh m-0">
          <IconTile icon={ListChecksIcon} tone="t" size="sm" />
          <h2 className="h2">Ready to make</h2>
        </div>
        <div className="ckl">
          {check(
            FilesIcon,
            'Template',
            TEMPLATE_NAME[report.template] ?? report.template,
            'content',
          )}
          {check(
            CalendarBlankIcon,
            'Period',
            period
              ? `${formatDate(period.from)} to ${formatDate(period.to)}${def.compare ? ', compared' : ''}`
              : (PRESET_LABEL[def.period.preset] ?? ''),
            'scope',
          )}
          {check(
            MapPinAreaIcon,
            'Areas',
            def.area ? 'One place' : 'Whole network',
            'scope',
          )}
          {check(
            UsersIcon,
            'Written for',
            audienceLabel(def.audience),
            'scope',
          )}
          {check(
            ListChecksIcon,
            'Sections',
            `${on.length} of ${def.sections.length}, ${plural(pages, 'page')}`,
            'content',
          )}
        </div>
        <div className="notice n-neu">
          <LockIcon size={18} aria-hidden="true" />
          <div>
            <p>
              {def.audience === 'internal'
                ? 'Internal: the audit extract may name administrators.'
                : 'No personal names or contact details print.'}
              {def.show_store_names
                ? ' Store names show.'
                : ' Store names are replaced by a number.'}
            </p>
          </div>
        </div>
        {catalogue && problem && (
          <p className="ferr" role="alert">
            <WarningIcon size={16} aria-hidden="true" />
            {problem}
          </p>
        )}
        <button
          type="button"
          className="btn pri full"
          disabled={busy || pending || on.length === 0}
          onClick={() => void generate()}
        >
          <FilePdfIcon size={16} aria-hidden="true" />
          {busy ? 'Starting…' : 'Make the PDF'}
        </button>
        <button
          type="button"
          className="btn sec full"
          disabled={pending}
          onClick={() => setScheduling(true)}
        >
          <CalendarCheckIcon size={16} aria-hidden="true" />
          Schedule it to repeat
        </button>
      </aside>
      {scheduling && (
        <ScheduleDialog
          reports={[report]}
          onClose={() => setScheduling(false)}
          onDone={setToast}
        />
      )}
      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}

// ---- After Make the PDF -----------------------------------------------

function Made({ report }: { report: Report }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const done = report.status !== 'failed';
  const crumb = `${TEMPLATE_NAME[report.template] ?? report.template}, ${audienceLabel(report.definition.audience)}`;
  const fact =
    report.status === 'ready'
      ? `Made ${formatTime(report.generated_at ?? '')}${report.author ? ` by ${report.author.name}` : ''}. It is also in Recent reports.`
      : report.status === 'building'
        ? 'Making the PDF. You can leave; it lands in Recent reports.'
        : 'The PDF failed. Nothing was lost.';

  const download = async () => {
    setBusy(true);
    setProblem(null);
    await downloadReport(report).catch((e: Error) =>
      setProblem(e.message || "The PDF didn't download."),
    );
    setBusy(false);
  };
  const retry = async () => {
    setBusy(true);
    const result = await generateReport(qc, report.id);
    setBusy(false);
    if (!result.ok) setProblem(result.error.message);
  };
  const backToContent = async () => {
    setBusy(true);
    const result = await saveReport(qc, report.id, { step: 3 });
    setBusy(false);
    if (result.ok)
      void navigate({
        to: '/reports/$reportId',
        params: { reportId: String(report.id) },
        search: { step: 'content' },
      });
    else setProblem(result.error.message);
  };
  const copy = async () => {
    if (!report.summary) return;
    await navigator.clipboard.writeText(report.summary).then(
      () => setToast('Summary copied. Paste it into a message.'),
      () =>
        setProblem("Couldn't copy here. Select the text in the PDF instead."),
    );
  };
  const progress = report.progress;
  const total = progress?.total ?? 0;
  const doneCount = progress?.done ?? 0;

  return (
    <>
      <BuilderTop
        step={3}
        done={done}
        onLeave={() => void navigate({ to: '/reports' })}
      />
      <BuilderHead title={report.title} fact={fact} crumb={crumb} />
      <div className="content">
        <section className="card">
          <div className="empty gap-3.5 px-6 py-14">
            {report.status === 'building' ? (
              <>
                <span className="genic">
                  <IconTile icon={FilePdfIcon} tone="o" size="lg" />
                  <span className="spin" aria-hidden="true" />
                </span>
                <h2 className="h1 text-[24px]">Making your PDF</h2>
                <p className="sub" role="status">
                  {progress?.label && doneCount < total
                    ? `Section ${doneCount + 1} of ${total}: ${progress.label}`
                    : (progress?.label ?? 'Waiting for its turn…')}
                </p>
                {total > 0 && (
                  <div
                    className="pgprog"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={total}
                    aria-valuenow={doneCount}
                    aria-label={`Section ${Math.min(total, doneCount + 1)} of ${total}`}
                  >
                    {Array.from({ length: total }, (_, i) => (
                      <span
                        key={i}
                        className={
                          i < doneCount ? 'ok' : i === doneCount ? 'now' : ''
                        }
                      >
                        {i < doneCount ? (
                          <CheckIcon
                            size={13}
                            weight="bold"
                            aria-hidden="true"
                          />
                        ) : (
                          i + 1
                        )}
                      </span>
                    ))}
                  </div>
                )}
                <Link to="/reports" className="btn sec">
                  <ArrowLeftIcon size={16} aria-hidden="true" />
                  Back to Reports
                </Link>
              </>
            ) : report.status === 'ready' ? (
              <>
                <Stamp word="Ready" sub="Handa na" ink />
                <div className="rfile">
                  <IconTile icon={FilePdfIcon} tone="o" size="lg" />
                  <div>
                    <b>{report.title}.pdf</b>
                    <small className="sub">
                      {plural(report.pages ?? 0, 'page')}
                      {report.size_bytes
                        ? `, ${(report.size_bytes / 1024 / 1024).toFixed(1)} MB`
                        : ''}
                      .{' '}
                      {report.period
                        ? `${formatDate(report.period.from)} to ${formatDate(report.period.to)}. `
                        : ''}
                      Written for {readers(report.definition.audience)}.
                    </small>
                  </div>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    className="btn pri"
                    disabled={busy}
                    onClick={() => void download()}
                  >
                    <DownloadSimpleIcon size={16} aria-hidden="true" />
                    Download PDF
                  </button>
                  {report.summary && (
                    <button
                      type="button"
                      className="btn sec"
                      onClick={() => void copy()}
                    >
                      <CopyIcon size={16} aria-hidden="true" />
                      Copy summary text
                    </button>
                  )}
                  {!report.scheduled && (
                    <button
                      type="button"
                      className="btn sec"
                      onClick={() => setScheduling(true)}
                    >
                      <CalendarCheckIcon size={16} aria-hidden="true" />
                      Make this repeat
                    </button>
                  )}
                </div>
                <Link to="/reports" className="lnk">
                  Back to Reports
                </Link>
              </>
            ) : (
              <>
                <IconTile icon={WarningOctagonIcon} tone="r" size="lg" />
                <h2 className="h1 text-[24px]">Couldn&apos;t make the PDF</h2>
                <p className="sub">
                  {report.error ??
                    'Your sections, notes and settings are kept.'}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    className="btn pri"
                    disabled={busy}
                    onClick={() => void retry()}
                  >
                    <ArrowClockwiseIcon size={16} aria-hidden="true" />
                    Try again
                  </button>
                  <button
                    type="button"
                    className="btn sec"
                    disabled={busy}
                    onClick={() => void backToContent()}
                  >
                    Back to Content
                  </button>
                </div>
              </>
            )}
            {problem && (
              <p className="ferr" role="alert">
                <WarningIcon size={16} aria-hidden="true" />
                {problem}
              </p>
            )}
          </div>
        </section>
      </div>
      {scheduling && (
        <ScheduleDialog
          reports={[report]}
          onClose={() => setScheduling(false)}
          onDone={setToast}
        />
      )}
      <Toast message={toast} onDone={clearToast} />
    </>
  );
}
