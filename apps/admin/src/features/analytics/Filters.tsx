import {
  ArrowCounterClockwiseIcon,
  CalendarBlankIcon,
  CaretDownIcon,
  CaretRightIcon,
  CheckIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  PackageIcon,
  StorefrontIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useDeferredValue, useState } from 'react';
import {
  Button,
  Checkbox,
  CheckboxGroup,
  Dialog,
  DialogTrigger,
  Heading,
  Modal,
  ModalOverlay,
  Popover,
  Radio,
  RadioGroup,
} from 'react-aria-components';

import { TYPE_LABEL } from '@/components/booking';
import { cx } from '@/lib/cx';
import { formatCount, formatDate, formatDay, manilaToday } from '@/lib/format';

import {
  type AnalyticsSearch,
  type AreasData,
  BOOKING_TYPES,
  isFiltered,
  type Level,
  LEVELS,
  MAX_DAYS,
  PERIOD_LABEL,
  type Period,
  placesQuery,
  daysIn,
  rangeOf,
  STORE_STATUSES,
  type StoreStatus,
} from './scope';

export const STATUS_LABEL: Record<StoreStatus, string> = {
  listed: 'Listed',
  not_listed: 'Not listed',
  low_credit: 'Low on credits',
  near_full: 'Near full',
};

type Set = (patch: Partial<AnalyticsSearch>) => void;
type Crumb = { level: Level; code: string; name: string };

/** One dropdown on the bar. Once it holds a value its key word hides (it stays in the accessible name). */
function Drop({
  icon: Glyph,
  name,
  value,
  on,
  width,
  children,
}: {
  icon: Icon;
  name: string;
  value: string;
  on: boolean;
  width?: number;
  children: (close: () => void) => ReactNode;
}) {
  return (
    <DialogTrigger>
      <Button
        className={cx('fdrop', on && 'on')}
        aria-label={`${name}: ${value}`}
      >
        <Glyph size={16} aria-hidden="true" />
        {!on && <span className="fk">{name}</span>}
        <b>{value}</b>
        <CaretDownIcon size={14} aria-hidden="true" />
      </Button>
      <Popover
        placement="bottom start"
        offset={6}
        className="pop"
        style={width ? { width } : undefined}
      >
        <Dialog className="pop-in outline-none" aria-label={name}>
          {({ close }) => children(close)}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/** A Location column: a place's children with their stores; picking one opens its own children to the right. */
function Column({
  title,
  query,
  picked,
  onPick,
}: {
  title: string;
  query: Parameters<typeof placesQuery>[0] | null;
  picked?: string;
  onPick: (place: Crumb) => void;
}) {
  const places = useQuery({
    ...placesQuery(query ?? {}),
    enabled: query !== null,
  });
  const rows = [...(places.data ?? [])].sort(
    (a, b) => b.stores - a.stores || a.name.localeCompare(b.name),
  );
  return (
    <div className="mc" role="group" aria-label={title}>
      <span className="mh">{title}</span>
      {query === null ? (
        <span className="mt">Pick one on the left</span>
      ) : places.isError ? (
        <span className="mt">Didn&apos;t load</span>
      ) : !places.data ? (
        <span className="mt">Loading</span>
      ) : !rows.length ? (
        <span className="mt">None here</span>
      ) : (
        rows.map((p) => (
          <button
            key={p.code}
            type="button"
            className={cx(p.code === picked && 'sel', !p.stores && 'muted')}
            aria-pressed={p.code === picked}
            onClick={() =>
              onPick({ level: p.level as Level, code: p.code, name: p.name })
            }
          >
            <span>{p.name}</span>
            <small>{p.stores ? formatCount(p.stores) : 'none'}</small>
          </button>
        ))
      )}
    </div>
  );
}

const COLUMN_TITLE: Record<Level, string> = {
  region: 'Region',
  province: 'Province',
  city: 'City or town',
  barangay: 'Barangay',
};

function LocationPicker({
  path,
  onApply,
  close,
}: {
  path: Crumb[];
  onApply: (place: Crumb | null) => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState<Crumb[]>(path);
  const [text, setText] = useState('');
  const search = useDeferredValue(text.trim());
  const results = useQuery({
    ...placesQuery({ search }),
    enabled: search.length >= 2,
  });
  const pick = (place: Crumb) =>
    setDraft((d) => [...d.slice(0, LEVELS.indexOf(place.level)), place]);
  const last = draft.at(-1);
  return (
    <>
      <label className="search">
        <MagnifyingGlassIcon size={16} aria-hidden="true" />
        <input
          className="inp"
          type="search"
          aria-label="Search a region, province, city or barangay"
          placeholder="Search a region, province, city or barangay"
          maxLength={60}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {search.length >= 2 ? (
        <div className="hits" role="group" aria-label="Places found">
          {results.isError ? (
            <p className="help">The search didn&apos;t load.</p>
          ) : !results.data ? (
            <p className="help">Searching</p>
          ) : !results.data.length ? (
            <p className="help">No place matches &ldquo;{search}&rdquo;.</p>
          ) : (
            results.data.map((p) => (
              <button
                key={p.code}
                type="button"
                onClick={() => {
                  onApply({
                    level: p.level as Level,
                    code: p.code,
                    name: p.name,
                  });
                  close();
                }}
              >
                <span>
                  <b>{p.name}</b>
                  <small>
                    {[COLUMN_TITLE[p.level as Level], p.path]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                </span>
                <small>
                  {p.stores ? `${formatCount(p.stores)} stores` : 'no stores'}
                </small>
              </button>
            ))
          )}
        </div>
      ) : (
        <div className="miller">
          <Column
            title="Region"
            query={{}}
            picked={draft[0]?.code}
            onPick={pick}
          />
          <Column
            title="Province"
            query={draft[0] ? { level: 'region', area: draft[0].code } : null}
            picked={draft[1]?.code}
            onPick={pick}
          />
          <Column
            title="City or town"
            query={draft[1] ? { level: 'province', area: draft[1].code } : null}
            picked={draft[2]?.code}
            onPick={pick}
          />
          <Column
            title="Barangay"
            query={draft[2] ? { level: 'city', area: draft[2].code } : null}
            picked={draft[3]?.code}
            onPick={pick}
          />
        </div>
      )}
      <div className="pf">
        <span className="help mr-auto">
          Counts are stores. Pick any level to narrow every tab.
        </span>
        <button
          type="button"
          className="btn ghost sm"
          onClick={() => {
            onApply(null);
            close();
          }}
        >
          Whole network
        </button>
        <button type="button" className="btn sec sm" onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className="btn pri sm"
          disabled={!last}
          onClick={() => {
            onApply(last ?? null);
            close();
          }}
        >
          {last ? `Show ${last.name}` : 'Show'}
        </button>
      </div>
    </>
  );
}

/** A custom range in Philippine days, checked before it is sent: the end on or after the start, up to today, 366 days at most. */
export function RangeDialog({
  open,
  initial,
  onClose,
  onApply,
}: {
  open: boolean;
  initial: { from: string; to: string };
  onClose: () => void;
  onApply: (range: { from: string; to: string }) => void;
}) {
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const today = manilaToday();
  const error =
    !from || !to
      ? 'Pick both days.'
      : to < from
        ? 'The end date must be on or after the start date.'
        : to > today
          ? 'Pick days up to today. Nothing has happened after it yet.'
          : daysIn({ from, to }) > MAX_DAYS
            ? `Pick ${MAX_DAYS} days or fewer.`
            : null;
  return (
    <ModalOverlay
      className="scrim"
      isOpen={open}
      onOpenChange={(o) => !o && onClose()}
      isDismissable
    >
      <Modal className="dlg">
        <Dialog className="outline-none">
          <div className="dh">
            <span className="disc ok" aria-hidden="true">
              <CalendarBlankIcon size={22} weight="bold" />
            </span>
            <div>
              <Heading slot="title" className="h2 dtitle">
                Custom range
              </Heading>
              <p className="sub">
                Dates are Philippine time. Up to {MAX_DAYS} days.
              </p>
            </div>
          </div>
          <div className="db">
            <div className="flex gap-3">
              <label className="fld flex-1">
                <span className="lab">From</span>
                <input
                  className="inp"
                  type="date"
                  max={today}
                  value={from}
                  aria-invalid={
                    Boolean(error && error !== 'Pick both days.') || undefined
                  }
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className="fld flex-1">
                <span className="lab">To</span>
                <input
                  className="inp"
                  type="date"
                  max={today}
                  value={to}
                  aria-invalid={
                    Boolean(error && error !== 'Pick both days.') || undefined
                  }
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </div>
            {error && (
              <p className="ferr" role="alert">
                {error}
              </p>
            )}
            {!error && (
              <p className="help">
                {formatDate(from)} to {formatDate(to)}, {daysIn({ from, to })}{' '}
                days.
              </p>
            )}
          </div>
          <div className="df">
            <button type="button" className="btn sec" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn pri"
              disabled={Boolean(error)}
              onClick={() => {
                onApply({ from, to });
                onClose();
              }}
            >
              Show range
            </button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

function ChecksPopover<T extends string>({
  title,
  options,
  value,
  apply,
  close,
  help,
  applyLabel,
}: {
  title: string;
  options: { id: T; label: string; count?: number }[];
  value: T[];
  apply: (picked: T[]) => void;
  close: () => void;
  help?: string;
  applyLabel: string;
}) {
  const [picked, setPicked] = useState<string[]>(value);
  return (
    <>
      <CheckboxGroup
        aria-label={title}
        value={picked}
        onChange={setPicked}
        className="cks"
      >
        {options.map((o) => (
          <Checkbox key={o.id} value={o.id} className="ck">
            <span className="box" aria-hidden="true">
              <CheckIcon size={14} weight="bold" />
            </span>
            {o.label}
            {o.count !== undefined && (
              <span className="cnt">{formatCount(o.count)}</span>
            )}
          </Checkbox>
        ))}
      </CheckboxGroup>
      {help && <p className="help">{help}</p>}
      <div className="pf">
        <button
          type="button"
          className="btn ghost sm mr-auto"
          onClick={() => setPicked([])}
        >
          Clear
        </button>
        <button type="button" className="btn sec sm" onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className="btn pri sm"
          onClick={() => {
            apply(picked as T[]);
            close();
          }}
        >
          {applyLabel}
        </button>
      </div>
    </>
  );
}

const listOf = <T extends string>(value: string | undefined) =>
  value ? (value.split(',') as T[]) : [];

/** The filter bar: the same row on every tab, every choice kept in the URL. */
export function FilterBar({
  search,
  set,
  areas,
}: {
  search: AnalyticsSearch;
  set: Set;
  areas: AreasData | undefined;
}) {
  const [custom, setCustom] = useState(false);
  const path = (areas?.scope.path ?? []) as Crumb[];
  const where = !search.area
    ? 'Philippines'
    : path.length
      ? path
          .slice(-2)
          .map((p) => p.name)
          .join(' › ')
      : 'Loading';
  const range = rangeOf(search);
  const period =
    search.period === 'custom'
      ? `${formatDay(range.from)} to ${formatDay(range.to)}`
      : PERIOD_LABEL[search.period];
  const stores = listOf<(typeof STORE_STATUSES)[number]>(search.stores);
  const types = listOf<(typeof BOOKING_TYPES)[number]>(search.types);
  const counts = areas?.totals.by_status;

  return (
    <div
      className="fbar"
      role="toolbar"
      aria-label="Filters, used by every tab"
    >
      <Drop
        icon={MapPinIcon}
        name="Location"
        value={where}
        on={Boolean(search.area)}
        width={860}
      >
        {(close) => (
          <LocationPicker
            path={path}
            close={close}
            onApply={(place) =>
              set(
                place
                  ? { level: place.level, area: place.code }
                  : { level: undefined, area: undefined },
              )
            }
          />
        )}
      </Drop>
      <Drop
        icon={CalendarBlankIcon}
        name="Period"
        value={`${period}${search.compare ? ', against before' : ''}`}
        on={search.period !== '30d' || Boolean(search.compare)}
        width={300}
      >
        {(close) => (
          <>
            <RadioGroup
              aria-label="Period"
              className="cks"
              value={search.period === 'custom' ? null : search.period}
              onChange={(value) => {
                set({
                  period: value as Period,
                  from: undefined,
                  to: undefined,
                });
                close();
              }}
            >
              {(Object.keys(PERIOD_LABEL) as Exclude<Period, 'custom'>[]).map(
                (p) => (
                  <Radio key={p} value={p} className="ck">
                    <span className="dot" aria-hidden="true" />
                    {PERIOD_LABEL[p]}
                  </Radio>
                ),
              )}
            </RadioGroup>
            <button
              type="button"
              className={cx('ck custom', search.period === 'custom' && 'on')}
              onClick={() => {
                close();
                setCustom(true);
              }}
            >
              <CalendarBlankIcon size={16} aria-hidden="true" />
              Custom range…
              <CaretRightIcon
                size={14}
                className="ml-auto"
                aria-hidden="true"
              />
            </button>
            <Checkbox
              className="ck"
              isSelected={Boolean(search.compare)}
              onChange={(on) => set({ compare: on || undefined })}
            >
              <span className="box" aria-hidden="true">
                <CheckIcon size={14} weight="bold" />
              </span>
              Compare with the{' '}
              {daysIn(range) === 1 ? 'day' : `${daysIn(range)} days`} before
            </Checkbox>
          </>
        )}
      </Drop>
      <Drop
        icon={StorefrontIcon}
        name="Stores"
        value={
          stores.length
            ? stores.map((s) => STATUS_LABEL[s]).join(', ')
            : 'All statuses'
        }
        on={stores.length > 0}
        width={320}
      >
        {(close) => (
          <ChecksPopover
            title="Store status"
            options={STORE_STATUSES.map((id) => ({
              id,
              label: STATUS_LABEL[id],
              count: counts?.[id],
            }))}
            value={stores}
            close={close}
            help="Low on credits and Near full are listed stores too, so a store can match more than one."
            applyLabel="Show matching stores"
            apply={(picked) => set({ stores: picked.join(',') || undefined })}
          />
        )}
      </Drop>
      <Drop
        icon={UsersIcon}
        name="Online Shoppers"
        value={search.shoppers === 'active' ? 'Active' : 'All'}
        on={search.shoppers === 'active'}
        width={280}
      >
        {(close) => (
          <>
            <RadioGroup
              aria-label="Online Shoppers"
              className="cks"
              value={search.shoppers}
              onChange={(value) => {
                set({ shoppers: value as 'all' | 'active' });
                close();
              }}
            >
              <Radio value="all" className="ck">
                <span className="dot" aria-hidden="true" />
                All Online Shoppers
              </Radio>
              <Radio value="active" className="ck">
                <span className="dot" aria-hidden="true" />
                Active accounts only
              </Radio>
            </RadioGroup>
            <p className="help">
              Counts bookings by the shoppers picked. Credit sales don&apos;t
              change: stores buy credits, not shoppers.
            </p>
          </>
        )}
      </Drop>
      <Drop
        icon={PackageIcon}
        name="Booking types"
        value={
          types.length ? types.map((t) => TYPE_LABEL[t]).join(', ') : 'All'
        }
        on={types.length > 0}
        width={300}
      >
        {(close) => (
          <ChecksPopover
            title="Booking types"
            options={BOOKING_TYPES.map((id) => ({
              id,
              label: TYPE_LABEL[id] ?? id,
            }))}
            value={types}
            close={close}
            applyLabel="Show"
            apply={(picked) =>
              set({
                types:
                  picked.length && picked.length < BOOKING_TYPES.length
                    ? picked.join(',')
                    : undefined,
              })
            }
          />
        )}
      </Drop>
      <span className="flex-1" />
      {isFiltered(search) && (
        <button
          type="button"
          className="btn sec sm"
          onClick={() =>
            set({
              level: undefined,
              area: undefined,
              stores: undefined,
              types: undefined,
              shoppers: 'all',
              compare: undefined,
              period: '30d',
              from: undefined,
              to: undefined,
            })
          }
        >
          <ArrowCounterClockwiseIcon size={16} aria-hidden="true" />
          Reset
        </button>
      )}
      {custom && (
        <RangeDialog
          open
          initial={range}
          onClose={() => setCustom(false)}
          onApply={(r) => set({ period: 'custom', ...r })}
        />
      )}
    </div>
  );
}
