import {
  ArrowClockwiseIcon,
  CheckIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';

import { PriceTag, Skeleton } from '@/components/kit';
import { Paging } from '@/components/list';
import { formatCount, formatJoined, formatTime } from '@/lib/format';

import { versionsQuery } from './api';

/** Every saved version of the pricing rules, newest first. The newest is the one in force. */
export function VersionsTab({
  page,
  onPage,
}: {
  page: number;
  onPage: (page: number) => void;
}) {
  const versions = useQuery(versionsQuery(page));

  if (versions.isError && !versions.data)
    return (
      <div className="notice n-warn" role="alert">
        <WarningIcon size={18} aria-hidden="true" />
        <div>
          <b>The rule versions didn&apos;t load</b>
          <p>{versions.error.message}</p>
        </div>
        <div className="acts">
          <button
            type="button"
            className="btn sec sm"
            onClick={() => void versions.refetch()}
          >
            <ArrowClockwiseIcon size={16} aria-hidden="true" />
            Retry
          </button>
        </div>
      </div>
    );
  if (!versions.data)
    return (
      <section
        className="card flush"
        aria-busy="true"
        aria-label="Loading versions"
      >
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skrow">
            <Skeleton width="10%" />
            <Skeleton width="20%" />
            <Skeleton width="40%" />
          </div>
        ))}
      </section>
    );

  const { items, total, lastPage } = versions.data;
  const newest = page === 1 ? items[0]?.version : undefined;
  return (
    <section className="card flush" aria-label="Rule versions">
      <div className="tscroll">
        <table className="tbl">
          <thead>
            <tr>
              <th scope="col">Version</th>
              <th scope="col">Saved by</th>
              <th scope="col">Reason</th>
              <th scope="col" className="r">
                Stores adjusted
              </th>
              <th scope="col" aria-sort="descending">
                Saved
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((v) => (
              <tr
                key={v.version}
                className={v.version === newest ? 'picked' : undefined}
              >
                <td className="whitespace-nowrap">
                  <b>v{v.version}</b>{' '}
                  {v.version === newest && (
                    <PriceTag kind="ok" icon={CheckIcon}>
                      Current
                    </PriceTag>
                  )}
                </td>
                <td>{v.actor_name ?? 'System'}</td>
                <td className="max-w-[48ch]">{v.reason}</td>
                <td className="r">{formatCount(v.stores_adjusted)}</td>
                <td className="sub whitespace-nowrap">
                  {v.created_at
                    ? `${formatJoined(v.created_at)}, ${formatTime(v.created_at)}`
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Paging
        page={page}
        lastPage={lastPage}
        shown={items.length}
        total={total}
        onPage={onPage}
      />
    </section>
  );
}
