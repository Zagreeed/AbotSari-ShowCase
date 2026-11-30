import {
  ArrowRightIcon,
  CaretRightIcon,
  CoinsIcon,
  LightbulbIcon,
  PackageIcon,
  StorefrontIcon,
  TrendUpIcon,
  UserPlusIcon,
} from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';

import { TYPE_LABEL } from '@/components/booking';
import { StackedColumns } from '@/components/charts';
import { SideSheet } from '@/components/dialogs';
import { IconTile, type Tone } from '@/components/kit';
import { FindingPin } from '@/features/reports/FindingPin';
import { cx } from '@/lib/cx';
import { eachDay, formatCount, formatDay, plural } from '@/lib/format';

import type {
  AnalyticsSearch,
  Finding,
  FindingKey,
  Range,
  ScopeParams,
} from './scope';

type Action = {
  label: string;
  detail: string;
  to: '/stores' | '/applications' | '/analytics';
  search?: Partial<AnalyticsSearch> | { filter: string };
};

const names = (stores: Finding['stores'], n = 2) => {
  const shown = stores.slice(0, n).map((s) => s.name);
  return stores.length > n
    ? `${shown.join(', ')} and ${stores.length - n} more`
    : shown.join(' and ');
};
const growth = (pct: number | null) =>
  pct === null
    ? 'new this period'
    : `${pct > 0 ? 'up' : 'down'} ${Math.abs(pct)}%`;

/**
 * Each finding's words, built only from the figures the API returned (P11: nothing is made up).
 * `how` says how it is worked out.
 */
export const COPY: Record<
  FindingKey,
  {
    icon: Icon;
    tone: Tone;
    title: (f: Finding) => string;
    summary: (f: Finding) => string;
    means: string;
    actions: (f: Finding, childLevel: string) => Action[];
    how: string;
  }
> = {
  near_full: {
    icon: PackageIcon,
    tone: 'r',
    title: (f) => `${plural(f.count, 'store')} 90% full or more`,
    summary: (f) =>
      `${names(f.stores)}. Shoppers there are turned away when no space is left.`,
    means:
      'A full store refuses new bookings even when the store down the street has room. Averages hide these hot spots, so they show here by name.',
    actions: () => [
      {
        label: 'See them in Stores',
        detail: 'Their space, credits and listing',
        to: '/stores',
        search: { filter: 'near_full' },
      },
      {
        label: 'Review applications',
        detail: 'A new store nearby takes the pressure off',
        to: '/applications',
      },
    ],
    how: 'A store counts when its held and reserved parcels reach 90% of its parcel space right now.',
  },
  unanswered_on_demand: {
    icon: TrendUpIcon,
    tone: 'a',
    title: (f) => `${plural(f.count, 'On-Demand request')} went unanswered`,
    summary: (f) =>
      `${growth(f.change_pct)} on the period before. Nobody accepted them before they expired.`,
    means:
      'On-Demand needs a store to answer quickly. Requests that expire unanswered are shoppers turned away, often by stores whose hours or space don’t fit.',
    actions: () => [
      {
        label: 'See the unanswered requests',
        detail: 'On-Demand bookings that expired',
        to: '/analytics',
        search: {
          tab: 'bookings',
          table: 'bookings',
          status: 'expired',
          types: 'on_demand',
        },
      },
    ],
    how: 'Counts On-Demand bookings made in the period that expired with no accept or decline from the store.',
  },
  shoppers_outgrowing_stores: {
    icon: UserPlusIcon,
    tone: 't',
    title: (f) =>
      `Shoppers grew faster than stores in ${f.areas[0]?.name ?? 'an area'}`,
    summary: (f) => {
      const a = f.areas[0];
      return a
        ? `${formatCount(a.current)} Online Shoppers booked there, up from ${formatCount(a.previous)}, and no new store joined.`
        : '';
    },
    means:
      'More shoppers per store means fuller shelves and more "Full" refusals. An area where shoppers grow faster than stores is where to recruit next.',
    actions: (f, childLevel) => [
      {
        label: 'Review applications first',
        detail: 'Applications from these areas help most',
        to: '/applications',
      },
      ...(childLevel === 'store'
        ? []
        : f.areas.slice(0, 1).map((a): Action => ({
            label: `Open ${a.name} on the map`,
            detail: 'Its stores and shoppers',
            to: '/analytics',
            search: {
              tab: 'explore',
              level: childLevel as AnalyticsSearch['level'],
              area: a.code,
            },
          }))),
    ],
    how: 'An area counts when at least 10 Online Shoppers booked there, 25% more than the period before, and no store was approved in it.',
  },
  fastest_growing_type: {
    icon: TrendUpIcon,
    tone: 'o',
    title: (f) =>
      `${TYPE_LABEL[f.type ?? ''] ?? 'A booking type'} bookings ${growth(f.change_pct)}`,
    summary: (f) =>
      `${formatCount(f.count)} this period, the fastest-growing type.`,
    means:
      'A type that grows fast changes what stores need: On-Demand needs quick answers, Pre-Scheduled needs space held ahead, Walk-In needs open hours.',
    actions: (f) => [
      {
        label: 'Open Bookings',
        detail: 'Per day, by type, and where each ended',
        to: '/analytics',
        search: { tab: 'bookings', types: f.type ?? undefined },
      },
    ],
    how: 'Compares each booking type with the same-length period before; a type counts with at least 10 before and 10% growth.',
  },
  low_credit: {
    icon: CoinsIcon,
    tone: 'o',
    title: (f) => `${plural(f.count, 'store')} low on credits`,
    summary: (f) =>
      `${names(f.stores)}. A store with no free credits can’t accept parcels.`,
    means:
      'Credits are what stores spend to accept parcels. A store that runs out stops taking bookings until it buys more.',
    actions: () => [
      {
        label: 'See them in Stores',
        detail: 'Sorted by credits left',
        to: '/stores',
        search: { filter: 'low_credit' },
      },
    ],
    how: 'A listed store counts when its free credits (its balance less reserved parcels) are 5 or fewer.',
  },
};

const ICONS: Record<FindingKey, Icon> = {
  near_full: StorefrontIcon,
  unanswered_on_demand: PackageIcon,
  shoppers_outgrowing_stores: UserPlusIcon,
  fastest_growing_type: TrendUpIcon,
  low_credit: CoinsIcon,
};

/** A finding as a card: it opens its sheet. */
export function FindingCard({
  finding,
  on,
  onOpen,
}: {
  finding: Finding;
  on?: boolean;
  onOpen: () => void;
}) {
  const copy = COPY[finding.key as FindingKey];
  return (
    <button
      type="button"
      className={cx('card insc', on && 'on')}
      onClick={onOpen}
    >
      <IconTile icon={ICONS[finding.key as FindingKey]} tone={copy.tone} />
      <span>
        <b>{copy.title(finding)}</b>
        <p>{copy.summary(finding)}</p>
      </span>
      <ArrowRightIcon size={16} aria-hidden="true" />
    </button>
  );
}

export function FindingsStrip({
  findings,
  onOpen,
}: {
  findings: Finding[];
  onOpen: (key: FindingKey) => void;
}) {
  if (!findings.length) return null;
  return (
    <section className="ins" aria-labelledby="fd">
      <div className="railh">
        <IconTile icon={LightbulbIcon} tone="a" size="sm" />
        <h2 id="fd" className="h2">
          More findings
        </h2>
      </div>
      <div className="insg">
        {findings.map((f) => (
          <FindingCard
            key={f.key}
            finding={f}
            onOpen={() => onOpen(f.key as FindingKey)}
          />
        ))}
      </div>
    </section>
  );
}

function Evidence({
  finding,
  range,
  previous,
}: {
  finding: Finding;
  range: Range;
  previous: Range;
}) {
  if (finding.stores.length) {
    return (
      <ul className="evs">
        {finding.stores.map((s) => (
          <li key={s.id}>
            <Link
              to="/stores/$storeId"
              params={{ storeId: String(s.id) }}
              className="lnk"
            >
              {s.name}
            </Link>
            <small className="sub">{s.barangay}</small>
            {s.percent !== null ? (
              <span
                className="capbar"
                role="img"
                aria-label={`${s.percent}% in use`}
              >
                <i
                  className="held"
                  style={{ flex: Math.min(s.percent, 100) }}
                />
                <i style={{ flex: Math.max(0, 100 - s.percent) }} />
              </span>
            ) : null}
            <b>
              {s.percent !== null
                ? `${s.percent}%`
                : plural(s.credits ?? 0, 'credit')}
            </b>
          </li>
        ))}
      </ul>
    );
  }
  if (finding.areas.length) {
    const max = Math.max(
      1,
      ...finding.areas.map((a) => Math.max(a.current, a.previous)),
    );
    return (
      <ul className="hbars">
        {finding.areas.map((a) => (
          <li key={a.code}>
            <span>{a.name}</span>
            <span className="grid gap-1">
              <span className="hb">
                <i
                  style={{
                    width: `${(a.current / max) * 100}%`,
                    background: 'var(--color-teal)',
                  }}
                />
              </span>
              <span className="hb">
                <i
                  style={{
                    width: `${(a.previous / max) * 100}%`,
                    background: 'var(--color-field)',
                  }}
                />
              </span>
            </span>
            <b>
              {formatCount(a.current)}{' '}
              <small className="sub">from {formatCount(a.previous)}</small>
            </b>
          </li>
        ))}
      </ul>
    );
  }
  const days = eachDay(range.from, range.to);
  const before = eachDay(previous.from, previous.to);
  const current = finding.days.current as Record<string, number>;
  const prior = finding.days.previous as Record<string, number>;
  return (
    <StackedColumns
      labels={days.map(formatDay)}
      series={[
        {
          key: 'now',
          label: 'This period',
          color: 'var(--color-act)',
          values: days.map((d) => current[d] ?? 0),
        },
      ]}
      previous={before.map((d) => prior[d] ?? 0)}
      previousLabel="The period before"
      format={formatCount}
      label={`Per day this period against the same days of the period before: ${formatCount(finding.count)} in all`}
      height={170}
    />
  );
}

export function FindingSheet({
  finding,
  range,
  previous,
  childLevel,
  params,
  onClose,
}: {
  finding: Finding | undefined;
  range: Range;
  previous: Range;
  childLevel: string;
  params: ScopeParams;
  onClose: () => void;
}) {
  if (!finding) return null;
  const copy = COPY[finding.key as FindingKey];
  return (
    <SideSheet
      open
      onClose={onClose}
      icon={<LightbulbIcon size={22} weight="duotone" />}
      title={copy.title(finding)}
      sub={`${formatDay(range.from)} to ${formatDay(range.to)}`}
    >
      <div className="shb">
        <div className="panel">
          <span className="lbl">Evidence</span>
          <Evidence finding={finding} range={range} previous={previous} />
        </div>
        <div>
          <h3 className="h3">What it means</h3>
          <p className="mt-1 leading-[22px]">
            {copy.summary(finding)} {copy.means}
          </p>
        </div>
        <div>
          <h3 className="h3">What you can do</h3>
          <div className="mt-2 grid gap-2">
            {copy.actions(finding, childLevel).map((a) => (
              <Link
                key={a.label}
                to={a.to}
                search={(a.search ?? {}) as never}
                className="srow"
                onClick={onClose}
              >
                <span>
                  <span className="st">{a.label}</span>
                  <small>{a.detail}</small>
                </span>
                <CaretRightIcon size={16} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
        <FindingPin
          finding={finding.key}
          title={copy.title(finding)}
          params={params}
          onLeave={onClose}
        />
        <p className="help">How this is worked out: {copy.how}</p>
      </div>
    </SideSheet>
  );
}
