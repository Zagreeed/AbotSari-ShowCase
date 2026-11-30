import { ArrowsClockwiseIcon, WarningIcon } from '@phosphor-icons/react';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

import { cx } from '@/lib/cx';
import { formatTime } from '@/lib/format';

/** The reads "Data as of" dates and refreshes: the Overview's and the Analytics page's. */
const dated = (q: { queryKey: readonly unknown[] }) =>
  q.queryKey[0] === 'overview' || q.queryKey[0] === 'analytics';

/**
 * "Data as of 9:42 AM": the oldest answer the page is showing. Pressing it refetches every
 * Overview or Analytics read. When a refetch fails after data loaded, it turns amber and keeps the old time.
 */
export function DataAsOf() {
  const queryClient = useQueryClient();
  const cache = queryClient.getQueryCache();
  const fetching = useIsFetching({ predicate: dated }) > 0;
  const snapshot = useSyncExternalStore(
    (notify) => cache.subscribe(notify),
    () => {
      const queries = cache
        .findAll({ predicate: dated, type: 'active' })
        .filter((q) => q.state.dataUpdatedAt > 0);
      if (queries.length === 0) return '';
      const oldest = Math.min(...queries.map((q) => q.state.dataUpdatedAt));
      const stale = queries.some((q) => q.state.status === 'error');
      return `${oldest}|${stale ? 1 : 0}`;
    },
  );
  if (!snapshot) return null;
  const [at, stale] = snapshot.split('|');

  return (
    <button
      type="button"
      className={cx('asof', stale === '1' && 'stale')}
      onClick={() =>
        void queryClient.refetchQueries({
          predicate: dated,
          type: 'active',
        })
      }
      disabled={fetching}
      aria-label={`${stale === '1' ? "Couldn't refresh. Showing" : 'Data as of'} ${formatTime(Number(at))}. Refresh`}
    >
      {stale === '1' ? (
        <WarningIcon size={16} aria-hidden="true" />
      ) : (
        <ArrowsClockwiseIcon
          size={16}
          aria-hidden="true"
          className={fetching ? 'motion-safe:animate-spin' : ''}
        />
      )}
      <span aria-hidden="true">
        {stale === '1' ? "Couldn't refresh, showing " : 'Data as of '}
        <b>{formatTime(Number(at))}</b>
      </span>
    </button>
  );
}
