import { CheckIcon, PushPinIcon } from '@phosphor-icons/react';
import {
  type QueryClient,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useState } from 'react';

import { areasQuery, type ScopeParams } from '@/features/analytics/scope';

import {
  createReport,
  type NewPin,
  pinsQuery,
  pinView,
  unpinView,
  type Pin,
} from './api';

type PinScope = Pin['scope'];

/** The filters a pin keeps: the place and the filter bar, never the dates (a report brings its own period). */
export const pinScope = (params: ScopeParams): PinScope => ({
  level: params.level ?? null,
  area: params.area ?? null,
  store_status: params.store_status ?? null,
  shopper_status: params.shopper_status === 'active' ? 'active' : null,
  types: params.types ?? null,
});

const same = (a: PinScope, b: PinScope) =>
  (Object.keys(b) as (keyof PinScope)[]).every(
    (k) => (a[k] ?? null) === (b[k] ?? null),
  );

/**
 * "Pin to report" on an Analytics chapter: keeps the chapter with the filters on screen, to add to
 * any report later. Pressed again, it unpins.
 */
export function PinButton({
  section,
  chapter,
  params,
}: {
  section: string;
  chapter: string;
  params: ScopeParams;
}) {
  const qc = useQueryClient();
  const pins = useQuery(pinsQuery);
  const areas = useQuery(areasQuery(params));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scope = pinScope(params);
  const pinned = pins.data?.find(
    (p) => p.section === section && same(p.scope, scope),
  );
  const place = params.area ? areas.data?.scope.name : null;
  const toggle = async () => {
    setBusy(true);
    setError(null);
    const result = pinned
      ? await unpinView(qc, pinned.id)
      : await pinView(qc, {
          section: section as NewPin['section'],
          label: place ? `${chapter}, ${place}` : chapter,
          scope: scope as NewPin['scope'],
        });
    setBusy(false);
    if (!result.ok) setError(result.error.message);
  };
  return (
    <span className="ml-auto inline-flex items-center gap-2">
      {error && (
        <span className="ferr m-0" role="alert">
          {error}
        </span>
      )}
      <button
        type="button"
        className="btn sec sm"
        aria-pressed={Boolean(pinned)}
        disabled={busy || pins.isPending}
        onClick={() => void toggle()}
      >
        {pinned ? (
          <CheckIcon size={14} aria-hidden="true" />
        ) : (
          <PushPinIcon size={14} aria-hidden="true" />
        )}
        {pinned ? 'Pinned to report' : 'Pin to report'}
      </button>
    </span>
  );
}

/** Each Analytics tab as report sections, for "Continue as a report". */
const TAB_SECTIONS: Record<string, string[]> = {
  explore: ['key_numbers', 'area_map'],
  revenue: ['money_overview', 'money_flows', 'credit_sales'],
  bookings: ['booking_demand', 'booking_funnel', 'booking_heatmap'],
  shoppers: ['network_growth'],
  stores: ['parcel_space', 'service_quality', 'store_league'],
};

/** "Continue as a report" from Export this view: a draft with this tab's sections, dates and filters, opened at Review. */
export const continueAsReport = (
  qc: QueryClient,
  title: string,
  tab: string,
  params: ScopeParams,
) =>
  createReport(qc, {
    title,
    template: 'view',
    view: {
      sections: (TAB_SECTIONS[tab] ?? TAB_SECTIONS.explore!) as 'key_numbers'[],
      from: params.from,
      to: params.to,
      scope: pinScope(params) as never,
    },
  });
