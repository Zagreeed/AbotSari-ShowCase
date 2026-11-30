import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  CaretDownIcon,
  CheckCircleIcon,
  ClockIcon,
  FileTextIcon,
  MapPinIcon,
  TrayIcon,
  UserIcon,
  WarningIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  ListBox,
  ListBoxItem,
  Popover,
  Radio,
  RadioGroup,
  Select,
  SelectValue,
} from 'react-aria-components';

import { IconTile, PriceTag, Skeleton } from '@/components/kit';
import { cx } from '@/lib/cx';
import { formatAge } from '@/lib/format';

import {
  type Application,
  citiesQuery,
  listQuery,
  type Tab,
  tabCountQuery,
} from './api';
import { StorePhoto } from './DocThumb';
import { DOC_NAMES, DOC_TYPES, docsByType, isOverdue } from './format';
import { useReview } from './review-store';

const TABS: { id: Tab; label: string }[] = [
  { id: 'waiting', label: 'Waiting' },
  { id: 'changes', label: 'Changes' },
  { id: 'decided', label: 'Decided' },
];
const ALL_AREAS = '__all__';

function Age({ since }: { since: string }) {
  const late = isOverdue(since);
  const age = formatAge(since);
  return (
    <span
      className={cx(
        'stk age',
        late ? 'stk-r' : age.includes('d') ? '' : 'stk-n',
      )}
      title={`Waiting ${age}${late ? ', over 2 days' : ''}`}
    >
      {late ? (
        <WarningIcon size={13} weight="bold" aria-hidden="true" />
      ) : age.includes('d') ? (
        <ClockIcon size={13} weight="bold" aria-hidden="true" />
      ) : null}
      {age}
      {late && <span className="vh">, over 2 days</span>}
    </span>
  );
}

/** Four document glyphs: a filled sheet once ticked, an outline when not, faint when not sent. */
function DocGlyphs({ app }: { app: Application }) {
  const ticks = useReview((s) => s.ticks);
  const docs = docsByType(app);
  const checked = docs.filter((d) => d && ticks[d.id]).length;
  return (
    <>
      <span className="docs4">
        <span className="vh">{checked} of 4 documents checked</span>
        {DOC_TYPES.map((type, i) => {
          const doc = docs[i];
          const ok = doc && ticks[doc.id];
          return (
            <span
              key={type}
              className={cx(ok && 'ok', !doc && 'none')}
              aria-hidden="true"
              title={`${DOC_NAMES[type]}: ${!doc ? 'not sent yet' : ok ? 'checked' : 'not checked'}`}
            >
              <FileTextIcon size={16} weight={ok ? 'fill' : 'regular'} />
            </span>
          );
        })}
      </span>
      <span className="dtext" aria-hidden="true">
        {checked} of 4
      </span>
    </>
  );
}

function Card({
  app,
  tab,
  selected,
  onSelect,
}: {
  app: Application;
  tab: Tab;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={cx('arow', selected && 'sel')}
      aria-current={selected || undefined}
      onClick={onSelect}
    >
      <StorePhoto app={app} width={52} />
      <span className="an">
        <b>{app.name}</b>
        <span className="s">
          <UserIcon size={14} aria-hidden="true" />
          {app.owner?.name}
        </span>
        <span className="s">
          <MapPinIcon size={14} aria-hidden="true" />
          {app.barangay}
        </span>
      </span>
      <span className="ar">
        {tab === 'decided' ? (
          app.status === 'approved' ? (
            <PriceTag kind="ok" icon={CheckCircleIcon}>
              Approved
            </PriceTag>
          ) : (
            <PriceTag kind="bad" icon={XIcon}>
              Rejected
            </PriceTag>
          )
        ) : app.status === 'changes_requested' ? (
          <>
            <PriceTag kind="wait" icon={ArrowCounterClockwiseIcon}>
              With owner
            </PriceTag>
            {app.reviewed_at && (
              <span
                className="stk age stk-n"
                title={`Sent back ${formatAge(app.reviewed_at)} ago`}
              >
                {formatAge(app.reviewed_at)}
              </span>
            )}
          </>
        ) : (
          <>
            {tab === 'changes' && (
              <PriceTag kind="own" icon={ArrowClockwiseIcon}>
                Resubmitted
              </PriceTag>
            )}
            {app.submitted_at && <Age since={app.submitted_at} />}
            <DocGlyphs app={app} />
          </>
        )}
      </span>
    </button>
  );
}

export function Queue({
  tab,
  city,
  page,
  selectedId,
  onSelect,
  onTab,
  onCity,
  onPage,
}: {
  tab: Tab;
  city: string | undefined;
  page: number;
  selectedId: number | undefined;
  onSelect: (id: number) => void;
  onTab: (tab: Tab) => void;
  onCity: (city: string | undefined) => void;
  onPage: (page: number) => void;
}) {
  const list = useQuery(listQuery(tab, city, page));
  const counts = {
    waiting: useQuery(tabCountQuery('waiting', city)),
    changes: useQuery(tabCountQuery('changes', city)),
    decided: useQuery(tabCountQuery('decided', city)),
  };
  const cities = useQuery(citiesQuery);
  const items = list.data?.items ?? [];
  const failed = list.isError && !list.data;

  return (
    <section className="card alist" aria-labelledby="queue-h">
      <div className="lh">
        <div className="flex items-center gap-2.5">
          <IconTile icon={TrayIcon} tone="o" size="sm" />
          <h2 id="queue-h" className="h2 mr-auto">
            Queue
          </h2>
          <span className="sub">
            {tab === 'decided' ? 'Latest first' : 'Oldest first'}
          </span>
        </div>
        <RadioGroup
          className="seg qtabs"
          aria-label="Queue"
          orientation="horizontal"
          value={tab}
          onChange={(value) => onTab(value as Tab)}
        >
          {TABS.map(({ id, label }) => (
            <Radio key={id} value={id}>
              {label}
              {counts[id].data && (
                <span className="n">{counts[id].data.total}</span>
              )}
            </Radio>
          ))}
        </RadioGroup>
        <Select
          aria-label="Area"
          className="area"
          selectedKey={city ?? ALL_AREAS}
          onSelectionChange={(key) =>
            onCity(key === ALL_AREAS ? undefined : String(key))
          }
        >
          <Button className={cx('fchip', city && 'on')}>
            <MapPinIcon size={14} aria-hidden="true" />
            <SelectValue />
            <CaretDownIcon size={14} aria-hidden="true" className="ml-auto" />
          </Button>
          <Popover placement="bottom start" offset={6}>
            <ListBox className="menu opts">
              <ListBoxItem id={ALL_AREAS}>All areas</ListBoxItem>
              {(cities.data ?? []).map((name) => (
                <ListBoxItem key={name} id={name}>
                  {name}
                </ListBoxItem>
              ))}
              {city && !(cities.data ?? []).includes(city) && (
                <ListBoxItem id={city}>{city}</ListBoxItem>
              )}
            </ListBox>
          </Popover>
        </Select>
      </div>

      <div className="qrows" aria-busy={list.isFetching || undefined}>
        {failed ? (
          <div className="notice n-warn" role="alert">
            <WarningIcon size={18} aria-hidden="true" />
            <div>
              <b>The queue didn&apos;t load</b>
              <p>{list.error.message}</p>
            </div>
            <div className="acts">
              <button
                type="button"
                className="btn sec sm"
                onClick={() => void list.refetch()}
              >
                <ArrowClockwiseIcon size={16} aria-hidden="true" />
                Retry
              </button>
            </div>
          </div>
        ) : !list.data ? (
          [0, 1, 2, 3].map((i) => (
            <div key={i} className="arow" aria-hidden="true">
              <Skeleton width="52px" height={40} radius={8} />
              <span className="an">
                <Skeleton width="150px" height={14} />
                <Skeleton width="110px" height={12} />
              </span>
            </div>
          ))
        ) : items.length === 0 ? (
          <div className="empty">
            {city ? (
              <>
                <p className="h3">No applications in {city}</p>
                <button
                  type="button"
                  className="btn sec sm"
                  onClick={() => onCity(undefined)}
                >
                  Show all areas
                </button>
              </>
            ) : tab === 'waiting' ? (
              <>
                <p className="h3">Nothing waiting</p>
                <p>
                  {counts.changes.data?.total
                    ? `New applications show up here. ${counts.changes.data.total} sent back ${counts.changes.data.total === 1 ? 'application is' : 'applications are'} under Changes, resubmitted ones at the top.`
                    : 'New applications show up here the moment owners submit them.'}
                </p>
              </>
            ) : tab === 'changes' ? (
              <>
                <p className="h3">No changes pending</p>
                <p>
                  Applications you send back stay here. Resubmitted ones move to
                  the top for review.
                </p>
              </>
            ) : (
              <>
                <p className="h3">Nothing decided yet</p>
                <p>Approved and rejected applications are listed here.</p>
              </>
            )}
          </div>
        ) : (
          items.map((app) => (
            <Card
              key={app.id}
              app={app}
              tab={tab}
              selected={app.id === selectedId}
              onSelect={() => onSelect(app.id)}
            />
          ))
        )}
      </div>

      {list.data && list.data.lastPage > 1 && (
        <div className="qpage">
          <button
            type="button"
            className="btn sec sm"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <ArrowLeftIcon size={14} aria-hidden="true" />
            Previous
          </button>
          <span className="sub">
            Page {list.data.page} of {list.data.lastPage}
          </span>
          <button
            type="button"
            className="btn sec sm"
            disabled={page >= list.data.lastPage}
            onClick={() => onPage(page + 1)}
          >
            Next
            <ArrowRightIcon size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {items.some((a) => a.status === 'pending_review') && (
        <p className="help keys">
          <span>
            <kbd className="kbd">j</kbd> <kbd className="kbd">k</kbd> move
            through the queue
          </span>
          <span>
            <kbd className="kbd">Space</kbd> looks right, next document
          </span>
          <span>
            <kbd className="kbd">←</kbd> <kbd className="kbd">→</kbd> documents
          </span>
          <span>
            <kbd className="kbd">Shift</kbd>+<kbd className="kbd">A</kbd>{' '}
            approve, 10 s to undo
          </span>
          <span>
            <kbd className="kbd">c</kbd> changes
          </span>
          <span>
            <kbd className="kbd">r</kbd> opens reject
          </span>
        </p>
      )}
    </section>
  );
}
