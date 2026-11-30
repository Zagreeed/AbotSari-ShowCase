import {
  MicrosoftExcelLogoIcon,
  TrayIcon,
  WarningIcon,
  WifiSlashIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { Stamp } from '@/components/kit';
import type { ApplicationsSearch } from '@/routes/_console/applications';
import { ApiError } from '@/lib/api-error';
import { cx } from '@/lib/cx';
import { formatAge, manilaToday } from '@/lib/format';
import { useOnline } from '@/lib/use-online';

import {
  applicationQuery,
  exportSheet,
  listQuery,
  type Tab,
  tabCountQuery,
} from './api';
import { currentDoc, Detail, DetailSkeleton, reviewState } from './Detail';
import { ChangesDialog, RejectDialog } from './dialogs';
import { ApproveHold, HOLD_MS } from './hold';
import { Queue } from './Queue';
import { useReview } from './review-store';

type DialogState =
  { type: 'reject' } | { type: 'changes'; preselect: number[] };

/**
 * Keys the board teaches: j/k move, Shift+A approves (after the hold), c and r open their dialogs.
 * Space ticks "Looks right" on the open document and ←/→ move between documents.
 */
function useReviewKeys(handlers: {
  move: (step: 1 | -1) => void;
  tickDoc: () => void;
  moveDoc: (step: 1 | -1) => void;
  approve: () => void;
  changes: () => void;
  reject: () => void;
  off: boolean;
}) {
  useEffect(() => {
    if (handlers.off) return;
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      const target = event.target as HTMLElement;
      if (
        target.matches?.(
          'textarea, select, [contenteditable], input:not([type=checkbox]):not([type=radio])',
        )
      )
        return;
      // Widgets that own their keys (tabs, lists, menus, dialogs) keep them.
      if (
        target.closest?.(
          '[role=tablist], [role=listbox], [role=menu], [role=dialog]',
        )
      )
        return;
      // Space still presses a focused button or link, except in the document viewer, where it ticks.
      if (
        event.key === ' ' &&
        target.matches?.('button, a, summary') &&
        !target.closest('.viewer')
      )
        return;
      if (event.key === ' ') handlers.tickDoc();
      else if (event.key === 'ArrowRight') handlers.moveDoc(1);
      else if (event.key === 'ArrowLeft') handlers.moveDoc(-1);
      else if (event.key === 'j') handlers.move(1);
      else if (event.key === 'k') handlers.move(-1);
      else if (event.key === 'A' && event.shiftKey) handlers.approve();
      else if (event.key === 'c') handlers.changes();
      else if (event.key === 'r') handlers.reject();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handlers]);
}

function ExportButton({ tab, city }: { tab: Tab; city: string | undefined }) {
  const [state, setState] = useState<'idle' | 'busy' | string>('idle');
  return (
    <>
      <button
        type="button"
        className={cx('btn sec', state === 'busy' && 'busy')}
        disabled={state === 'busy'}
        onClick={() => {
          setState('busy');
          exportSheet(tab, city).then(
            (blob) => {
              const href = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = href;
              link.download = `store-applications-${manilaToday()}.xlsx`;
              link.click();
              URL.revokeObjectURL(href);
              setState('idle');
            },
            (error: unknown) =>
              setState(
                error instanceof ApiError
                  ? error.message
                  : "The export didn't download.",
              ),
          );
        }}
      >
        {state !== 'busy' && (
          <MicrosoftExcelLogoIcon size={16} aria-hidden="true" />
        )}
        {state === 'busy' ? 'Exporting' : 'Export Excel'}
      </button>
      {state !== 'idle' && state !== 'busy' && (
        <span className="xerr" role="alert">
          {state}
        </span>
      )}
    </>
  );
}

export function ApplicationsPage() {
  const search = useSearch({ from: '/_console/applications' });
  const navigate = useNavigate({ from: '/applications' });
  const set = (patch: Partial<ApplicationsSearch>) =>
    void navigate({
      search: (prev) => ({ ...prev, ...patch }),
      replace: true,
      // Picking a card, a document or a tab keeps the window where it is.
      resetScroll: false,
    });

  const online = useOnline();
  const list = useQuery(listQuery(search.tab, search.city, search.page));
  const waiting = useQuery(tabCountQuery('waiting', undefined));
  const changes = useQuery(tabCountQuery('changes', search.city));
  // While a new tab or page loads, the previous list stays on screen; never pick from it.
  const items = (!list.isPlaceholderData && list.data?.items) || [];
  const selectedId = search.id ?? items[0]?.id;
  const detail = useQuery({
    ...applicationQuery(selectedId ?? 0),
    enabled: selectedId !== undefined,
  });
  const ticks = useReview((s) => s.ticks);
  const hold = useReview((s) => s.hold);
  const outcome = useReview((s) =>
    selectedId === undefined ? undefined : s.outcomes[selectedId],
  );
  const startHold = useReview((s) => s.startHold);
  const cancelled = useReview((s) => s.cancelled);
  const setCancelled = useReview((s) => s.setCancelled);
  const [dialog, setDialog] = useState<DialogState | null>(null);

  // The picked application stays in the URL, so a decision that drops it from the list keeps it open.
  const firstId = items[0]?.id;
  useEffect(() => {
    if (search.id === undefined && firstId !== undefined)
      void navigate({
        search: (prev) => ({ ...prev, id: firstId }),
        replace: true,
        resetScroll: false,
      });
  }, [search.id, firstId, navigate]);

  const app = detail.data;
  const state = app ? reviewState(app, ticks) : undefined;
  const index = items.findIndex((a) => a.id === selectedId);
  // Next steps through reviewable rows only; in Changes it never opens one still with the owner.
  const nextApp =
    search.tab === 'decided'
      ? undefined
      : items.find(
          (a, i) =>
            a.id !== selectedId &&
            a.status === 'pending_review' &&
            (index < 0 || i >= index),
        );

  const select = (id: number) => set({ id, doc: undefined });
  const approve = () => {
    if (!app || !state?.canApprove || hold) return;
    useReview.getState().keyFor(app.id, 'approve');
    startHold(
      { appId: app.id, name: app.name, documentIds: state.documentIds },
      HOLD_MS,
    );
  };
  const present = state?.docs.filter((d) => d !== undefined) ?? [];
  const doc = app && currentDoc(app, search.doc);
  const docAt = (step: number) =>
    present[
      (present.findIndex((d) => d.id === doc?.id) + step + present.length) %
        present.length
    ]!;
  const moveDoc = (step: 1 | -1) => {
    if (doc && present.length > 1) set({ doc: docAt(step).id });
  };
  // The same locks as the checkbox. Ticking moves on to the next document still unticked.
  const tickDoc = () => {
    if (!doc || !state?.pending || hold || outcome?.type === 'sending') return;
    const on = !ticks[doc.id];
    useReview.getState().tick(doc.id, on);
    if (!on) return;
    const next = present
      .map((_, i) => docAt(i + 1))
      .find((d) => d.id !== doc.id && !ticks[d.id]);
    if (next) set({ doc: next.id });
  };
  const openChanges = (preselect: number[] = []) =>
    state?.pending && !hold && setDialog({ type: 'changes', preselect });
  const openReject = () =>
    state?.pending && !hold && setDialog({ type: 'reject' });

  useReviewKeys({
    off: dialog !== null,
    move: (step) => {
      const next = items[index + step];
      if (next) select(next.id);
    },
    tickDoc,
    moveDoc,
    approve,
    changes: () => openChanges(),
    reject: openReject,
  });

  const waitingTotal = waiting.data?.total;
  const fact =
    waiting.isError && !waiting.data
      ? "The waiting count didn't load"
      : !waiting.data
        ? 'Loading the queue'
        : waitingTotal === 0
          ? 'Nothing waiting'
          : `${waitingTotal} waiting${waiting.data.first?.submitted_at ? `, oldest ${formatAge(waiting.data.first.submitted_at)}` : ''}`;

  const emptyWaiting =
    list.data &&
    !list.isPlaceholderData &&
    items.length === 0 &&
    search.id === undefined;

  return (
    <>
      <header className="phead">
        <span className="pgi" aria-hidden="true">
          <TrayIcon size={28} weight="duotone" />
        </span>
        <div>
          <h1>Store applications</h1>
          <p>{fact}</p>
        </div>
        <div className="acts">
          <ExportButton tab={search.tab} city={search.city} />
        </div>
      </header>
      <div className="content">
        {!online && (
          <div className="notice n-warn" role="status">
            <WifiSlashIcon size={18} aria-hidden="true" />
            <div>
              <b>You&apos;re offline</b>
              <p>
                Decisions can&apos;t be sent and nothing is queued. The queue
                refreshes by itself when you reconnect.
              </p>
            </div>
          </div>
        )}
        {cancelled && (
          <div className="notice n-warn" role="status">
            <WarningIcon size={18} aria-hidden="true" />
            <div>
              <b>The approval of {cancelled} was cancelled</b>
              <p>
                You left the page before the 10 seconds ran out, so nothing was
                sent.
              </p>
            </div>
            <div className="acts">
              <button
                type="button"
                className="btn sec sm"
                aria-label="Dismiss"
                onClick={() => setCancelled(null)}
              >
                <XIcon size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
        <div className="split">
          <Queue
            tab={search.tab}
            city={search.city}
            page={search.page}
            selectedId={selectedId}
            onSelect={select}
            onTab={(tab) =>
              set({ tab, page: 1, id: undefined, doc: undefined })
            }
            onCity={(city) =>
              set({ city, page: 1, id: undefined, doc: undefined })
            }
            onPage={(page) => set({ page, id: undefined, doc: undefined })}
          />
          {selectedId !== undefined ? (
            <Detail
              id={selectedId}
              docId={search.doc}
              nextApp={nextApp}
              onDoc={(doc) => set({ doc })}
              onNext={select}
              onBack={() => set({ id: undefined, doc: undefined })}
              onReject={openReject}
              onChanges={openChanges}
              onApprove={approve}
            />
          ) : emptyWaiting ? (
            <section className="card adet" aria-labelledby="empty-h">
              <div className="empty m-auto">
                {search.tab === 'waiting' && !search.city ? (
                  <>
                    <Stamp word="All clear" sub="Walang naghihintay" />
                    <h2 id="empty-h" className="h3">
                      No applications waiting
                    </h2>
                    <p>
                      New applications land in the queue the moment owners
                      submit them.
                    </p>
                    {(changes.data?.total ?? 0) > 0 && (
                      <button
                        type="button"
                        className="btn sec"
                        onClick={() =>
                          set({ tab: 'changes', page: 1, id: undefined })
                        }
                      >
                        See sent back applications
                      </button>
                    )}
                  </>
                ) : (
                  <h2 id="empty-h" className="h3">
                    Nothing to open here
                  </h2>
                )}
              </div>
            </section>
          ) : list.isError && !list.data ? (
            <section className="card adet" aria-label="No application open" />
          ) : (
            <DetailSkeleton />
          )}
        </div>
      </div>
      <ApproveHold openId={selectedId} onOpen={select} />
      {app && dialog?.type === 'reject' && (
        <RejectDialog app={app} open onClose={() => setDialog(null)} />
      )}
      {app && dialog?.type === 'changes' && (
        <ChangesDialog
          app={app}
          open
          preselect={dialog.preselect}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
