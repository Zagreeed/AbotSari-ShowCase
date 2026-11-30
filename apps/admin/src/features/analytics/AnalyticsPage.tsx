import {
  NotePencilIcon,
  ChartBarIcon,
  CoinsIcon,
  DownloadSimpleIcon,
  FilePdfIcon,
  MapTrifoldIcon,
  PackageIcon,
  StorefrontIcon,
  UsersIcon,
  WifiSlashIcon,
} from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { useState } from 'react';
import {
  Radio,
  RadioGroup,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from 'react-aria-components';

import { DecisionDialog } from '@/components/dialogs';
import { continueAsReport } from '@/features/reports/PinButton';
import { cx } from '@/lib/cx';
import { saveBlob } from '@/components/list';
import { formatDay } from '@/lib/format';
import { useOnline } from '@/lib/use-online';

import { Explore } from './Explore';
import { STATUS_LABEL } from './Filters';
import { FilterBar } from './Filters';
import { COPY, FindingSheet } from './Findings';
import { Records } from './Records';
import {
  type AnalyticsSearch,
  areasQuery,
  bookingsQuery,
  exportView,
  type FindingKey,
  findingsQuery,
  type Range,
  type Tab as TabId,
  TABLE_RESET,
  TABS,
  useScope,
} from './scope';
import { TAB_BODY } from './tabs';

const TAB: Record<TabId, [string, Icon]> = {
  explore: ['Explore', MapTrifoldIcon],
  revenue: ['Revenue', CoinsIcon],
  bookings: ['Bookings', PackageIcon],
  shoppers: ['Online Shoppers', UsersIcon],
  stores: ['Stores', StorefrontIcon],
};

const span = (r: Range) =>
  r.from === r.to
    ? formatDay(r.to)
    : `${formatDay(r.from)} to ${formatDay(r.to)}`;

export function AnalyticsPage() {
  const { search, set, params, range, previous } = useScope();
  const online = useOnline();
  const areas = useQuery(areasQuery(params));
  const findings = useQuery(findingsQuery(params));
  const bookings = useQuery({
    ...bookingsQuery(params),
    enabled: search.tab === 'explore',
  });
  const [exporting, setExporting] = useState(false);
  const where = areas.data
    ? areas.data.scope.level === 'network'
      ? 'Whole network'
      : areas.data.scope.path
          .slice(-2)
          .map((p) => p.name)
          .join(', ')
    : 'Loading';
  const top = findings.data?.findings[0];
  const fact = !areas.data
    ? 'Loading'
    : search.period === 'today' && bookings.data?.total === 0
      ? 'No bookings yet today'
      : top
        ? COPY[top.key as FindingKey].title(top)
        : `${where}, ${span(range)}`;
  const finding = findings.data?.findings.find((f) => f.key === search.finding);
  const tabTo = (tab: TabId) =>
    set({ tab, table: undefined, finding: undefined, ...TABLE_RESET });

  return (
    <>
      <header className="phead teal">
        <span className="pgi" aria-hidden="true">
          <ChartBarIcon size={30} weight="duotone" />
        </span>
        <div className="min-w-0">
          <h1>Analytics</h1>
          <p>{fact}</p>
        </div>
        <div className="acts">
          <button
            type="button"
            className="btn pri"
            onClick={() => setExporting(true)}
          >
            <DownloadSimpleIcon size={16} aria-hidden="true" />
            Export this view
          </button>
        </div>
        <span className="hang" aria-label="Scope">
          {where}, {span(range)}
          {search.compare ? `, against ${span(previous)}` : ''}
        </span>
      </header>
      <div className="content">
        {!online && (
          <div className="notice n-warn" role="status">
            <WifiSlashIcon size={18} aria-hidden="true" />
            <div>
              <b>You&apos;re offline</b>
              <p>
                The figures shown are the last ones loaded. They refresh by
                themselves when you reconnect.
              </p>
            </div>
          </div>
        )}
        <Tabs
          selectedKey={search.tab}
          onSelectionChange={(key) => tabTo(key as TabId)}
        >
          <TabList className="tabs itabs" aria-label="Analytics sections">
            {TABS.map((id) => {
              const [label, Glyph] = TAB[id];
              return (
                <Tab key={id} id={id}>
                  {({ isSelected }) => (
                    <>
                      {isSelected && (
                        <motion.span
                          layoutId="tabmark"
                          className="tabmark"
                          transition={{
                            type: 'spring',
                            bounce: 0,
                            duration: 0.35,
                          }}
                        />
                      )}
                      <span className="tic">
                        <Glyph size={17} weight="duotone" aria-hidden="true" />
                      </span>
                      <span className="tlb">{label}</span>
                    </>
                  )}
                </Tab>
              );
            })}
          </TabList>
          <FilterBar search={search} set={set} areas={areas.data} />
          {TABS.map((id) => (
            <TabPanel key={id} id={id} className="an-panel outline-none">
              {search.table ? (
                <Records
                  table={search.table}
                  search={search}
                  set={set}
                  params={params}
                />
              ) : id === 'explore' ? (
                <Explore
                  search={search}
                  set={set}
                  range={range}
                  areas={areas}
                  bookings={bookings}
                  findings={findings}
                  onFinding={(key) => set({ finding: key })}
                />
              ) : (
                <TabBody
                  tab={id}
                  search={search}
                  set={set}
                  params={params}
                  range={range}
                  previous={previous}
                  areas={areas.data}
                />
              )}
            </TabPanel>
          ))}
        </Tabs>
      </div>
      <FindingSheet
        finding={finding}
        range={range}
        previous={previous}
        childLevel={areas.data?.child_level ?? 'region'}
        params={params}
        onClose={() => set({ finding: undefined })}
      />
      {exporting && (
        <ExportDialog
          search={search}
          where={where}
          range={range}
          previous={previous}
          onClose={() => setExporting(false)}
          params={params}
        />
      )}
    </>
  );
}

function TabBody({
  tab,
  ...props
}: { tab: Exclude<TabId, 'explore'> } & Parameters<
  (typeof TAB_BODY)['revenue']
>[0]) {
  const Body = TAB_BODY[tab];
  return <Body {...props} />;
}

const SECTION: Record<TabId, string> = {
  explore: 'Explore: the map, its figures and the findings',
  revenue: 'Revenue: credit sales, plans and the four kinds of money',
  bookings: 'Bookings: per day, the funnel and busiest days',
  shoppers: 'Online Shoppers: new shoppers and shoppers per store',
  stores: 'Stores: parcel space or ratings',
};

/** "Export this view": a one-time PDF of the screen (a print route) or the view's tables as an Excel workbook. */
function ExportDialog({
  search,
  where,
  range,
  previous,
  params,
  onClose,
}: {
  search: AnalyticsSearch;
  where: string;
  range: Range;
  previous: Range;
  params: Parameters<typeof exportView>[0];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [format, setFormat] = useState<'pdf' | 'xlsx'>('pdf');
  const [title, setTitle] = useState(`${where}, ${span(range)}`);
  const [state, setState] = useState<'idle' | 'busy' | string>('idle');
  const filters = [
    search.stores
      ? `Stores: ${search.stores
          .split(',')
          .map((s) => STATUS_LABEL[s as keyof typeof STATUS_LABEL])
          .join(', ')}`
      : null,
    search.shoppers === 'active' ? 'Active Online Shoppers' : null,
    search.types
      ? `Booking types: ${search.types.replaceAll('_', ' ').replaceAll(',', ', ')}`
      : null,
  ].filter(Boolean);
  const run = () => {
    if (format === 'pdf') {
      const query = new URLSearchParams();
      for (const [k, v] of Object.entries({
        ...search,
        title: title.trim() || undefined,
      })) {
        if (v !== undefined && v !== '') query.set(k, String(v));
      }
      // Same tab family, so the print page reads the same session (sessionStorage is copied on open).
      window.open(`/print/analytics?${query}`, '_blank');
      onClose();
      return;
    }
    setState('busy');
    exportView(params).then(
      (blob) => {
        saveBlob(blob, `analytics-${range.from}-to-${range.to}.xlsx`);
        onClose();
      },
      (error: Error) =>
        setState(error.message || "The export didn't download."),
    );
  };
  return (
    <DecisionDialog
      open
      onClose={onClose}
      tone="own"
      wide
      icon={<DownloadSimpleIcon size={22} weight="bold" />}
      title="Export this view"
      sub="A one-time copy of exactly what this view shows, with its filters locked in."
    >
      <div className="db">
        <div className="fld">
          <span className="lab" id="fmt-l">
            Format
          </span>
          <RadioGroup
            className="seg"
            orientation="horizontal"
            aria-labelledby="fmt-l"
            value={format}
            onChange={(v) => setFormat(v as 'pdf' | 'xlsx')}
          >
            <Radio value="pdf">
              <FilePdfIcon size={15} aria-hidden="true" />
              PDF
            </Radio>
            <Radio value="xlsx">Excel tables</Radio>
          </RadioGroup>
        </div>
        {format === 'pdf' && (
          <label className="fld">
            <span className="lab">Title on the PDF</span>
            <input
              className="inp"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        )}
        <div className="panel">
          <span className="lbl">What it captures</span>
          <dl className="kv">
            <dt>Period</dt>
            <dd>
              {span(range)}
              {search.compare ? `, against ${span(previous)}` : ''}
            </dd>
            <dt>Area</dt>
            <dd>{where}</dd>
            <dt>Filters</dt>
            <dd>{filters.length ? filters.join('. ') : 'None'}</dd>
            <dt>Section</dt>
            <dd>
              {format === 'pdf'
                ? SECTION[search.tab]
                : 'Every tab’s tables, one sheet each'}
            </dd>
            <dt>Data</dt>
            <dd>
              The same server figures the screen shows. Money kinds stay on
              their own sheets, never added together.
            </dd>
          </dl>
        </div>
        {state !== 'idle' && state !== 'busy' && (
          <p className="ferr" role="alert">
            {state}
          </p>
        )}
      </div>
      <div className="df">
        <button type="button" className="btn sec" onClick={onClose}>
          Cancel
        </button>
        <span className="flex-1" />
        <button
          type="button"
          className="btn sec"
          disabled={state === 'busy'}
          onClick={() => {
            setState('busy');
            void continueAsReport(
              qc,
              title.trim() || `${where}, ${span(range)}`,
              search.tab,
              params,
            ).then((result) => {
              if (!result.ok) {
                setState(result.error.message);
                return;
              }
              onClose();
              void navigate({
                to: '/reports/$reportId',
                params: { reportId: String(result.data.id) },
                search: { step: 'review' },
              });
            });
          }}
        >
          <NotePencilIcon size={16} aria-hidden="true" />
          Continue as a report
        </button>
        <button
          type="button"
          className={cx('btn pri', state === 'busy' && 'busy')}
          disabled={state === 'busy'}
          onClick={run}
        >
          {state === 'busy'
            ? 'Exporting'
            : format === 'pdf'
              ? 'Open the PDF'
              : 'Download Excel'}
        </button>
      </div>
    </DecisionDialog>
  );
}
