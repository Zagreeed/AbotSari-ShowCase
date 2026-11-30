import { HouseIcon, WifiSlashIcon } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { lazy, Suspense, useState } from 'react';
import { Radio, RadioGroup } from 'react-aria-components';

import { formatDay, formatTime } from '@/lib/format';
import { useOnline } from '@/lib/use-online';

import { AlertBanner, NeedsAttention, SystemDesk } from './Attention';
import { BusiestStores, RegionMap } from './Bottom';
import { PERIOD_LABEL, type Period, rangesFor } from './queries';
import { type Metric, Wall } from './Wall';

// Recharts only draws in the drawer, so it loads when a tarp is first opened.
const Drawer = lazy(() =>
  import('./Drawer').then((m) => ({ default: m.Drawer })),
);

function OfflineNotice() {
  const queryClient = useQueryClient();
  const updated = queryClient
    .getQueryCache()
    .findAll({ queryKey: ['overview'] })
    .map((q) => q.state.dataUpdatedAt)
    .filter(Boolean);
  return (
    <div className="notice n-warn" role="status">
      <WifiSlashIcon size={18} aria-hidden="true" />
      <div>
        <b>You&apos;re offline</b>
        <p>
          {updated.length
            ? `Figures are from ${formatTime(Math.min(...updated))}. `
            : ''}
          They refresh by themselves when you reconnect.
        </p>
      </div>
    </div>
  );
}

export function OverviewPage() {
  const search = useSearch({ from: '/_console/' });
  const navigate = useNavigate({ from: '/' });
  const online = useOnline();
  // Only a tarp click scrolls to the drawer; opening the page with ?metric= in the URL does not jump.
  const [openedByClick, setOpenedByClick] = useState(false);
  const { current, previous } = rangesFor(search.period);
  const set = (patch: Partial<typeof search>) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });
  const span =
    current.from === current.to
      ? `today, ${formatDay(current.to)}`
      : `${formatDay(current.from)} to ${formatDay(current.to)}`;

  return (
    <>
      <header className="phead">
        <span className="pgi" aria-hidden="true">
          <HouseIcon size={30} weight="duotone" />
        </span>
        <div className="min-w-0">
          <h1>Overview</h1>
          <p>Whole network, {span}</p>
        </div>
        <div className="acts">
          <RadioGroup
            className="seg"
            orientation="horizontal"
            aria-label="Period"
            value={search.period}
            onChange={(value) => set({ period: value as Period })}
          >
            {(Object.keys(PERIOD_LABEL) as Period[]).map((period) => (
              <Radio key={period} value={period}>
                {PERIOD_LABEL[period]}
              </Radio>
            ))}
          </RadioGroup>
        </div>
      </header>
      <div className="content">
        {!online && <OfflineNotice />}
        <AlertBanner />
        <NeedsAttention
          showAll={search.attention === 'all'}
          onShowAll={(all) => set({ attention: all ? 'all' : undefined })}
        />
        <section aria-labelledby="nw">
          <div className="railh">
            <h2 id="nw" className="h2">
              The network,{' '}
              {PERIOD_LABEL[search.period].toLowerCase() === 'today'
                ? 'today'
                : `last ${PERIOD_LABEL[search.period].toLowerCase()}`}
            </h2>
            <span className="sub">Open a tarp to see its chart</span>
          </div>
          <Wall
            current={current}
            previous={previous}
            picked={search.metric}
            onPick={(metric?: Metric) => {
              setOpenedByClick(true);
              set({ metric, view: undefined });
            }}
          />
        </section>
        <Suspense fallback={null}>
          <AnimatePresence>
            {search.metric && (
              <Drawer
                key={search.metric}
                metric={search.metric}
                range={current}
                table={search.view === 'table'}
                onTable={(table) => set({ view: table ? 'table' : undefined })}
                onClose={() => set({ metric: undefined, view: undefined })}
                revealOnOpen={openedByClick}
              />
            )}
          </AnimatePresence>
        </Suspense>
        <div className="ovb">
          <RegionMap range={current} />
          <BusiestStores range={current} />
          <SystemDesk />
        </div>
      </div>
    </>
  );
}
