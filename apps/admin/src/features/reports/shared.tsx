import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowsLeftRightIcon,
  CalendarDotsIcon,
  CardholderIcon,
  ChartBarIcon,
  ChartLineUpIcon,
  CheckIcon,
  CloudCheckIcon,
  CoinsIcon,
  EyeIcon,
  FileTextIcon,
  FlagIcon,
  FunnelIcon,
  GaugeIcon,
  GridFourIcon,
  HandCoinsIcon,
  type Icon,
  InfoIcon,
  LightbulbIcon,
  ListChecksIcon,
  ListNumbersIcon,
  MapPinAreaIcon,
  MapTrifoldIcon,
  PackageIcon,
  PlusIcon,
  PresentationChartIcon,
  PushPinIcon,
  ShieldCheckIcon,
  SquaresFourIcon,
  StarIcon,
  StorefrontIcon,
  TargetIcon,
} from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { cx } from '@/lib/cx';
import { formatTime } from '@/lib/format';

import type { Report, Schedule, SectionSpec, TemplateSpec } from './api';

/** The catalogue's icon names, as Phosphor glyphs. */
const ICONS: Record<string, Icon> = {
  'file-text': FileTextIcon,
  'list-numbers': ListNumbersIcon,
  'squares-four': SquaresFourIcon,
  'presentation-chart': PresentationChartIcon,
  lightbulb: LightbulbIcon,
  'arrows-left-right': ArrowsLeftRightIcon,
  package: PackageIcon,
  'grid-four': GridFourIcon,
  'calendar-dots': CalendarDotsIcon,
  funnel: FunnelIcon,
  flag: FlagIcon,
  'chart-line-up': ChartLineUpIcon,
  gauge: GaugeIcon,
  storefront: StorefrontIcon,
  'map-trifold': MapTrifoldIcon,
  star: StarIcon,
  coins: CoinsIcon,
  'chart-bar': ChartBarIcon,
  cardholder: CardholderIcon,
  'hand-coins': HandCoinsIcon,
  'shield-check': ShieldCheckIcon,
  info: InfoIcon,
  plus: PlusIcon,
  'push-pin': PushPinIcon,
};
export const iconOf = (name: string): Icon => ICONS[name] ?? FileTextIcon;

export const AUDIENCE = {
  internal: ['Internal', 'Names and the audit extract stay in'],
  partner: ['Partner', 'No personal names or contact details'],
  investor: ['Investor', 'Totals only: no names, no store table'],
} as const;
export type Audience = keyof typeof AUDIENCE;
/** "head office", "partners", "investors": who a report is for, mid-sentence. */
export const readers = (a: string) =>
  a === 'internal'
    ? 'head office'
    : a === 'investor'
      ? 'investors'
      : 'partners';
export const audienceLabel = (a: string) => AUDIENCE[a as Audience]?.[0] ?? a;

export const PRESET_LABEL: Record<string, string> = {
  this_month: 'This month so far',
  last_month: 'Last month',
  last_quarter: 'Last quarter',
  last_week: 'Last week',
  custom: 'Custom',
};

export const TEMPLATE_NAME: Record<string, string> = {
  exec: 'Executive summary',
  net: 'Store network report',
  money: 'Money and credits',
  blank: 'Blank report',
  pinned: 'From pinned views',
  view: 'From an Analytics view',
};

export const sectionAllowed = (
  spec: SectionSpec | undefined,
  audience: string,
) => Boolean(spec?.audiences.includes(audience));

/** A mini A4 cover: the template's colour band and glyph. */
export function Cover({
  template,
  big,
}: {
  template: Pick<TemplateSpec, 'icon' | 'tone'>;
  big?: boolean;
}) {
  const Glyph = ICONS[template.icon] ?? FileTextIcon;
  if (template.tone === 'n')
    return (
      <span className={cx('rcov rc-n', big && 'big')} aria-hidden="true">
        <Glyph size={big ? 32 : 22} />
      </span>
    );
  return (
    <span
      className={cx('rcov', `rc-${template.tone}`, big && 'big')}
      aria-hidden="true"
    >
      <span className="rb" />
      <Glyph size={big ? 32 : 22} weight="duotone" />
      <span className="rl" />
      <span className="rl s" />
      <span className="rl" />
    </span>
  );
}

export const STEPS = [
  ['purpose', 'Purpose', TargetIcon, 'Pick a template or start blank'],
  ['scope', 'Scope', MapPinAreaIcon, 'Period, areas and who reads it'],
  ['content', 'Content', ListChecksIcon, 'Choose and order the sections'],
  ['review', 'Review', EyeIcon, 'Read every page, then make the PDF'],
] as const;
export type Step = (typeof STEPS)[number][0];
export const stepIndex = (step: Step) => STEPS.findIndex(([s]) => s === step);
/** The editable steps: Purpose happens once, before the draft exists. */
export type BuilderStep = Exclude<Step, 'purpose'>;
export const stepOf = (n: number): BuilderStep =>
  STEPS[Math.min(3, Math.max(1, n - 1))]![0] as BuilderStep;

/**
 * The builder's top bar: back to Reports, the four stops (done ticked, current teal), when the
 * draft was last saved, and Back / Continue.
 */
export function BuilderTop({
  step,
  done,
  report,
  saving,
  onLeave,
  onStep,
  onBack,
  onNext,
  nextLabel = 'Continue',
}: {
  step: number;
  done?: boolean;
  report?: Report;
  saving?: boolean;
  onLeave: () => void;
  onStep?: (step: BuilderStep) => void;
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
}) {
  return (
    <div className="rtop">
      <button type="button" className="btn ghost sm" onClick={onLeave}>
        <ArrowLeftIcon size={16} aria-hidden="true" />
        Reports
      </button>
      <nav className="rsteps" aria-label="Report steps">
        {STEPS.map(([id, label, Glyph], i) => {
          const isDone = done || i < step;
          const current = !done && i === step;
          const can =
            Boolean(onStep) && report !== undefined && id !== 'purpose';
          return (
            <span key={id} className="rstepw">
              {i > 0 && (
                <span
                  className={cx('sline', (i <= step || done) && 'on')}
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                className={cx('rsb', isDone && 'done')}
                aria-current={current ? 'step' : undefined}
                disabled={!can || current}
                onClick={() => id !== 'purpose' && onStep?.(id)}
              >
                <span className="sb" aria-hidden="true">
                  {isDone ? (
                    <CheckIcon size={16} weight="bold" />
                  ) : (
                    <Glyph size={16} weight="duotone" />
                  )}
                </span>
                <span>
                  <small>Step {i + 1}</small>
                  {label}
                </span>
              </button>
            </span>
          );
        })}
      </nav>
      <span className="sp" />
      {!done && (
        <>
          {report && (
            <span className="sub saved" role="status">
              <CloudCheckIcon size={16} aria-hidden="true" />
              {saving
                ? 'Saving…'
                : `Draft saved ${formatTime(report.updated_at ?? '')}`}
            </span>
          )}
          {onBack && (
            <button type="button" className="btn sec" onClick={onBack}>
              <ArrowLeftIcon size={16} aria-hidden="true" />
              Back
            </button>
          )}
          {onNext && (
            <button type="button" className="btn pri" onClick={onNext}>
              {nextLabel}
              <ArrowRightIcon size={16} aria-hidden="true" />
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** The page head on builder screens: breadcrumb, title and one fact line. */
export function BuilderHead({
  title,
  fact,
  crumb,
}: {
  title: string;
  fact: string;
  crumb: string;
}) {
  return (
    <header className="phead teal">
      <span className="pgi" aria-hidden="true">
        <FileTextIcon size={28} weight="duotone" />
      </span>
      <div className="min-w-0">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/reports">Reports</Link>
          <span aria-hidden="true">›</span>
          <span>{crumb}</span>
        </nav>
        <h1>{title}</h1>
        <p>{fact}</p>
      </div>
    </header>
  );
}

/** Sheet sizes in CSS pixels (96 per inch), matching the server's A4 sheets. */
const SHEET = { portrait: [794, 1121], landscape: [1123, 792] } as const;

/**
 * One printed page of the server's HTML, shown in a sandboxed frame: no scripts, no access to the
 * console (KNOWN-PROBLEMS P9). The frame shows only page `n`, scaled to `width`.
 */
export function PreviewFrame({
  html,
  n,
  orientation,
  width,
  title,
}: {
  html: string;
  n: number;
  orientation: string;
  width: number;
  title: string;
}) {
  const [w, h] = SHEET[orientation === 'landscape' ? 'landscape' : 'portrait'];
  const scale = width / w;
  const one = `<style>html,body{background:transparent!important;margin:0}.sheet{display:none!important;margin:0!important;box-shadow:none!important}#page-${n}{display:flex!important}</style>`;
  return (
    <div className="pframe" style={{ width, height: Math.round(h * scale) }}>
      <iframe
        title={title}
        sandbox=""
        srcDoc={html + one}
        tabIndex={-1}
        style={{ width: w, height: h, transform: `scale(${scale})` }}
      />
    </div>
  );
}

export function Pending({ children }: { children: ReactNode }) {
  return (
    <div className="empty" role="status">
      {children}
    </div>
  );
}

const FREQ: Record<string, string> = {
  weekly: 'Every week',
  monthly: 'Every month',
  quarterly: 'Every quarter',
};
const WEEKDAY = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const ordinal = (n: number) =>
  `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
/** "Every month on the 1st at 8:00 AM". */
export const when = (s: Pick<Schedule, 'frequency' | 'day' | 'time'>) => {
  const [h, m] = s.time.split(':').map(Number) as [number, number];
  const clock = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  const on =
    s.frequency === 'weekly'
      ? `on ${WEEKDAY[s.day - 1]}`
      : s.frequency === 'quarterly'
        ? `on the ${ordinal(s.day)} of Jan, Apr, Jul and Oct`
        : `on the ${ordinal(s.day)}`;
  return `${FREQ[s.frequency] ?? s.frequency} ${on} at ${clock}`;
};
