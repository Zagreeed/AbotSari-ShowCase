import {
  ClockCounterClockwiseIcon,
  CoinsIcon,
  type Icon,
  PlusIcon,
  SlidersHorizontalIcon,
  WifiSlashIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { useCallback, useState } from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';

import { Toast } from '@/components/dialogs';
import { useDrafts } from '@/lib/drafts';
import { formatJoined } from '@/lib/format';
import { useOnline } from '@/lib/use-online';
import type { PlansSearch } from '@/routes/_console/plans';

import { plansQuery, policyQuery, type Plan } from './api';
import { PlanSheet } from './PlanSheet';
import { PlansTab } from './PlansTab';
import { BASE, EDIT, PricingTab } from './PricingTab';
import { VersionsTab } from './VersionsTab';

type TabId = PlansSearch['tab'];
const TAB: Record<TabId, [string, Icon]> = {
  plans: ['Plans', CoinsIcon],
  pricing: ['Store pricing rules', SlidersHorizontalIcon],
  versions: ['Rule versions', ClockCounterClockwiseIcon],
};

const list = (names: string[]) =>
  names.length < 3
    ? names.join(' and ')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** The plans stores buy credits on, and the fee rules they price within. One orange (owner) tarp. */
export function PlansPage() {
  const search = useSearch({ from: '/_console/plans' });
  const navigate = useNavigate({ from: '/plans' });
  const online = useOnline();
  const plans = useQuery(plansQuery);
  const policy = useQuery(policyQuery);
  const editing = useDrafts((s) => Boolean(s.drafts[BASE]));
  const [sheet, setSheet] = useState<Plan | 'new' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);

  const set = (patch: Partial<PlansSearch>) =>
    void navigate({
      search: (prev) => ({ ...prev, ...patch }),
      replace: true,
      resetScroll: false,
    });

  const offered = plans.data?.filter((p) => p.is_active) ?? [];
  const off = plans.data?.filter((p) => !p.is_active).map((p) => p.name) ?? [];
  const fact =
    search.tab === 'plans'
      ? !plans.data
        ? 'Credit plans'
        : `${offered.length ? `${offered.length} ${offered.length === 1 ? 'plan' : 'plans'} on sale.` : 'No plan on sale: stores can’t buy credits.'}${
            off.length
              ? ` ${list(off)} ${off.length === 1 ? 'is' : 'are'} not offered.`
              : ''
          }`
      : policy.data
        ? `Fee rules version ${policy.data.version}, in force since ${formatJoined(policy.data.created_at ?? '')}`
        : 'Fee rules';

  const startEditing = () => {
    if (!policy.data) return;
    useDrafts.getState().clear(EDIT);
    useDrafts.getState().save(BASE, { version: policy.data.version });
  };

  return (
    <>
      <header className="phead">
        <span className="pgi" aria-hidden="true">
          <CoinsIcon size={28} weight="duotone" />
        </span>
        <div>
          <h1>Credit plans</h1>
          <p>{fact}</p>
        </div>
        <div className="acts">
          {search.tab === 'plans' && (
            <button
              type="button"
              className="btn pri"
              onClick={() => setSheet('new')}
            >
              <PlusIcon size={16} aria-hidden="true" />
              New plan
            </button>
          )}
          {search.tab === 'pricing' && !editing && (
            <button
              type="button"
              className="btn sec"
              disabled={!policy.data}
              onClick={startEditing}
            >
              <SlidersHorizontalIcon size={16} aria-hidden="true" />
              Change rules
            </button>
          )}
        </div>
      </header>

      <div className="content">
        {!online && (
          <div className="notice n-warn" role="status">
            <WifiSlashIcon size={18} aria-hidden="true" />
            <div>
              <b>You&apos;re offline</b>
              <p>
                What shows is what last loaded. Changes need the server; drafts
                are kept until you send them.
              </p>
            </div>
          </div>
        )}
        <Tabs
          selectedKey={search.tab}
          onSelectionChange={(key) => set({ tab: key as TabId })}
        >
          <TabList className="tabs itabs" aria-label="Credit plans sections">
            {(Object.keys(TAB) as TabId[]).map((id) => {
              const [label, Glyph] = TAB[id];
              return (
                <Tab key={id} id={id}>
                  {({ isSelected }) => (
                    <>
                      {isSelected && (
                        <motion.span
                          layoutId="planmark"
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
                      <span className="tlb">
                        {label}
                        {id === 'plans' && plans.data
                          ? ` (${plans.data.length})`
                          : ''}
                      </span>
                    </>
                  )}
                </Tab>
              );
            })}
          </TabList>
          <TabPanel id="plans" className="an-panel outline-none">
            <PlansTab onEdit={setSheet} onDone={setToast} />
          </TabPanel>
          <TabPanel id="pricing" className="an-panel outline-none">
            <PricingTab onDone={setToast} />
          </TabPanel>
          <TabPanel id="versions" className="an-panel outline-none">
            <VersionsTab page={search.page} onPage={(page) => set({ page })} />
          </TabPanel>
        </Tabs>
      </div>

      {sheet && (
        <PlanSheet
          key={sheet === 'new' ? 'new' : sheet.id}
          plan={sheet === 'new' ? null : sheet}
          open
          onClose={() => setSheet(null)}
          onDone={setToast}
        />
      )}
      <Toast message={toast} onDone={clearToast} />
    </>
  );
}
