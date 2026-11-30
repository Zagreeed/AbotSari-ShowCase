import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CaretDownIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockIcon,
  FilesIcon,
  LockSimpleIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  MapPinIcon,
  PackageIcon,
  StorefrontIcon,
  TimerIcon,
  UserIcon,
  WarningCircleIcon,
  WarningIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { PriceTag, Skeleton, Stamp, type TagKind } from '@/components/kit';
import { meQuery } from '@/features/auth/api';
import { ApiError } from '@/lib/api-error';
import { cx } from '@/lib/cx';
import { formatAge, formatTime } from '@/lib/format';

import {
  type Application,
  applicationQuery,
  type Doc,
  listForShoppers,
  sendDecision,
} from './api';
import {
  DECISION_VERB,
  DOC_NAMES,
  DOC_TYPES,
  docNoun,
  docsByType,
  formatDate,
  formatDayTime,
  hourLine,
  hoursSummary,
  isExpired,
} from './format';
import { DocThumb, StorePhoto, useDocumentUrl } from './DocThumb';
import { holdStyle, useCountdown } from './hold';
import { useReview } from './review-store';

const STATUS: Record<
  string,
  { kind: TagKind; icon: typeof ClockIcon; label: string }
> = {
  pending_review: { kind: 'wait', icon: ClockIcon, label: 'Waiting review' },
  changes_requested: {
    kind: 'wait',
    icon: ArrowCounterClockwiseIcon,
    label: 'Changes requested',
  },
  approved: { kind: 'ok', icon: CheckCircleIcon, label: 'Approved' },
  rejected: { kind: 'bad', icon: XIcon, label: 'Rejected' },
  draft: { kind: 'neu', icon: FilesIcon, label: 'Draft' },
  inactive: { kind: 'neu', icon: LockSimpleIcon, label: 'Inactive' },
};

const STAMPS = {
  approved: { word: 'Approved', sub: 'Aprubado', tone: 'ok' },
  changes_requested: {
    word: 'Changes requested',
    sub: 'Ibinalik',
    tone: 'hold',
  },
  rejected: { word: 'Rejected', sub: 'Tinanggihan', tone: 'bad' },
} as const;

/** What the page can do with the open application right now; the decision keys read the same. */
export function reviewState(app: Application, ticks: Record<number, true>) {
  const docs = docsByType(app);
  const present = docs.filter((d): d is Doc => Boolean(d));
  const expired = present.filter((d) => isExpired(d));
  const left = DOC_TYPES.length - present.filter((d) => ticks[d.id]).length;
  return {
    docs,
    expired,
    left,
    pending: app.status === 'pending_review',
    canApprove:
      app.status === 'pending_review' &&
      present.length === DOC_TYPES.length &&
      expired.length === 0 &&
      left === 0,
    documentIds: present.map((d) => d.id),
  };
}

/** The document on screen: the one picked in the URL, else the first one on file. */
export function currentDoc(app: Application, docId: number | undefined) {
  const present = docsByType(app).filter((d): d is Doc => Boolean(d));
  return present.find((d) => d.id === docId) ?? present[0];
}

/** The image streamed with the token into an object URL, revoked as soon as it isn't shown (P7). */
function DocImage({
  appId,
  doc,
  zoom,
  turn,
}: {
  appId: number;
  doc: Doc;
  zoom: number;
  turn: number;
}) {
  const image = useDocumentUrl(appId, doc.id);
  const src = image.src;

  if (image.isError) {
    const missing =
      image.error instanceof ApiError && image.error.status === 404;
    return (
      <div className="empty" role="alert">
        <WarningCircleIcon size={28} aria-hidden="true" />
        <p className="h3">
          {missing ? 'This file is missing' : "The document didn't load"}
        </p>
        <p>
          {missing
            ? 'Ask the owner to upload it again with Request changes.'
            : image.error.message}
        </p>
        {!missing && (
          <button
            type="button"
            className="btn sec sm"
            onClick={() => void image.refetch()}
          >
            <ArrowClockwiseIcon size={16} aria-hidden="true" />
            Retry
          </button>
        )}
      </div>
    );
  }
  if (!src) return <Skeleton width="62%" height={420} radius={6} />;
  return (
    <>
      <img
        className="docimg"
        src={src}
        alt={`${DOC_NAMES[doc.document_type]} sent by the owner`}
        style={{ transform: `scale(${zoom}) rotate(${turn}deg)` }}
      />
      <button
        type="button"
        className="btn sec sm ico fullsize"
        aria-label="Open full size"
        title="Open full size"
        onClick={() => window.open(src, '_blank', 'noopener')}
      >
        <ArrowUpRightIcon size={16} aria-hidden="true" />
      </button>
    </>
  );
}

function Viewer({
  app,
  docId,
  onDoc,
  locked,
  inkStamp,
}: {
  app: Application;
  docId: number | undefined;
  onDoc: (id: number) => void;
  locked: boolean;
  inkStamp: boolean;
}) {
  const ticks = useReview((s) => s.ticks);
  const tick = useReview((s) => s.tick);
  const docs = docsByType(app);
  const present = docs.filter((d): d is Doc => Boolean(d));
  const doc = currentDoc(app, docId);
  const [view, setView] = useState({ id: doc?.id, zoom: 1, turn: 0 });
  // A new document starts at fit, upright.
  const { zoom, turn } = view.id === doc?.id ? view : { zoom: 1, turn: 0 };
  const setZoom = (z: number) => setView({ id: doc?.id, zoom: z, turn });
  const index = doc ? present.indexOf(doc) : -1;
  const stamp = STAMPS[app.status as keyof typeof STAMPS];
  const pending = app.status === 'pending_review';

  return (
    <div className={cx('viewer', locked && 'locked')}>
      <div className="film" role="group" aria-label="Documents">
        {DOC_TYPES.map((type, i) => {
          const d = docs[i];
          const expired = d && isExpired(d);
          const ok = d && ticks[d.id];
          const sentBack = d?.review_status === 'rejected';
          return (
            <button
              key={type}
              type="button"
              className={cx('fi', d && d.id === doc?.id && 'sel')}
              aria-pressed={Boolean(d && d.id === doc?.id)}
              disabled={!d}
              onClick={() => d && onDoc(d.id)}
            >
              <span className="ft">
                {d ? (
                  <DocThumb
                    appId={app.id}
                    docId={d.id}
                    alt=""
                    fallback={
                      <FilesIcon
                        size={26}
                        weight="duotone"
                        aria-hidden="true"
                      />
                    }
                  />
                ) : (
                  <FilesIcon size={26} weight="duotone" aria-hidden="true" />
                )}
                {pending && ok && (
                  <span className="fok" aria-hidden="true">
                    <CheckIcon size={13} weight="bold" />
                  </span>
                )}
              </span>
              <span className="fn">{DOC_NAMES[type]}</span>
              <span className="vh">
                ,{' '}
                {!d
                  ? 'not sent yet'
                  : expired
                    ? 'expired'
                    : pending
                      ? ok
                        ? 'checked'
                        : 'not checked'
                      : sentBack
                        ? 'sent back'
                        : d.review_status}
              </span>
              {!d && <span className="help">Not sent yet</span>}
              {expired && (
                <PriceTag kind="bad" icon={WarningCircleIcon}>
                  Expired
                </PriceTag>
              )}
              {!expired && sentBack && (
                <PriceTag kind="wait" icon={ArrowCounterClockwiseIcon}>
                  Sent back
                </PriceTag>
              )}
            </button>
          );
        })}
      </div>
      <div className="stage">
        {doc ? (
          <>
            <div className="stbar">
              <span className="dn">{DOC_NAMES[doc.document_type]}</span>
              <span className="dm">{doc.original_name}</span>
              {isExpired(doc) ? (
                <PriceTag kind="bad" icon={WarningCircleIcon}>
                  Expired {formatDate(doc.expires_on!)}
                </PriceTag>
              ) : (
                <span className="dm">
                  {doc.expires_on
                    ? `Expires ${formatDate(doc.expires_on)}`
                    : 'No expiry'}
                </span>
              )}
              <span className="flex-1" />
              <span className="seg zoom" role="group" aria-label="Zoom">
                <button
                  type="button"
                  aria-label="Zoom out"
                  disabled={zoom <= 0.5}
                  onClick={() => setZoom(Math.max(0.5, zoom - 0.25))}
                >
                  <MagnifyingGlassMinusIcon size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-pressed={zoom === 1}
                  onClick={() => setZoom(1)}
                >
                  Fit
                </button>
                <button
                  type="button"
                  aria-label="Zoom in"
                  disabled={zoom >= 3}
                  onClick={() => setZoom(Math.min(3, zoom + 0.25))}
                >
                  <MagnifyingGlassPlusIcon size={16} aria-hidden="true" />
                </button>
              </span>
              <button
                type="button"
                className="btn sec sm ico"
                aria-label="Rotate"
                title="Rotate"
                onClick={() =>
                  setView({ id: doc.id, zoom, turn: (turn + 90) % 360 })
                }
              >
                <ArrowCounterClockwiseIcon size={16} aria-hidden="true" />
              </button>
              {pending && (
                // A real checkbox, ticked one document at a time: there is no all-at-once tick.
                <label
                  className={cx('btn sm lr', ticks[doc.id] ? 'teal' : 'sec')}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(ticks[doc.id])}
                    disabled={locked}
                    aria-keyshortcuts="Space"
                    onChange={(e) => tick(doc.id, e.target.checked)}
                  />
                  <span
                    className={cx('box', ticks[doc.id] && 'on')}
                    aria-hidden="true"
                  >
                    <CheckIcon size={13} weight="bold" />
                  </span>
                  Looks right
                  <kbd className="kbd" aria-hidden="true">
                    Space
                  </kbd>
                </label>
              )}
            </div>
            {doc.review_reason && doc.review_status === 'rejected' && (
              <p className="sentback">
                <b>Sent back:</b> {doc.review_reason}
              </p>
            )}
            <div className="canvas">
              {stamp && (
                <div className="stampat">
                  <Stamp
                    word={stamp.word}
                    sub={stamp.sub}
                    tone={stamp.tone}
                    ink={inkStamp}
                  />
                </div>
              )}
              {present.length > 1 && (
                <>
                  <button
                    type="button"
                    className="nx l"
                    aria-label="Previous document"
                    onClick={() =>
                      onDoc(
                        present[(index - 1 + present.length) % present.length]!
                          .id,
                      )
                    }
                  >
                    <ArrowLeftIcon size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="nx r"
                    aria-label="Next document"
                    onClick={() =>
                      onDoc(present[(index + 1) % present.length]!.id)
                    }
                  >
                    <ArrowRightIcon size={16} aria-hidden="true" />
                  </button>
                </>
              )}
              <DocImage appId={app.id} doc={doc} zoom={zoom} turn={turn} />
            </div>
          </>
        ) : (
          <div className="canvas">
            <div className="empty">
              <p className="h3">No documents on file</p>
              <p>The owner hasn&apos;t uploaded any documents yet.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function DecisionBar({
  app,
  nextApp,
  onNext,
  onReject,
  onChanges,
  onApprove,
}: {
  app: Application;
  nextApp: Application | undefined;
  onNext: (id: number) => void;
  onReject: () => void;
  onChanges: (preselect?: number[]) => void;
  onApprove: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: me } = useQuery(meQuery);
  const ticks = useReview((s) => s.ticks);
  const outcome = useReview((s) => s.outcomes[app.id]);
  const setOutcome = useReview((s) => s.setOutcome);
  const hold = useReview((s) => (s.hold?.appId === app.id ? s.hold : null));
  const endHold = useReview((s) => s.endHold);
  const left = useCountdown(hold?.endsAt);
  const [listing, setListing] = useState<'idle' | 'busy' | string>('idle');
  const state = reviewState(app, ticks);
  const refresh = () => {
    setOutcome(app.id, undefined);
    void queryClient.invalidateQueries({
      queryKey: applicationQuery(app.id).queryKey,
    });
  };
  const next = nextApp && (
    <button
      type="button"
      className="btn pri"
      onClick={() => onNext(nextApp.id)}
    >
      Next: {nextApp.name}
      <ArrowRightIcon size={16} aria-hidden="true" />
    </button>
  );

  if (outcome?.type === 'conflict') {
    const last = [...(app.history ?? [])]
      .reverse()
      .find((h) => h.type === 'application' && h.to !== 'pending_review');
    const who =
      last?.actor && me && last.actor.id === me.id ? 'You' : last?.actor?.name;
    return (
      <div className="dbar">
        <p className="why" role="alert">
          <b>Someone else already reviewed this.</b>{' '}
          {last && who && last.occurred_at
            ? `${who} ${DECISION_VERB[last.to] ?? last.to} at ${formatTime(last.occurred_at)}.`
            : 'Refresh to see where it stands.'}
        </p>
        <span className="sp" />
        <button type="button" className="btn pri" onClick={refresh}>
          <ArrowClockwiseIcon size={16} aria-hidden="true" />
          Refresh application
        </button>
      </div>
    );
  }
  if (outcome?.type === 'stale' && state.pending) {
    return (
      <div className="dbar">
        <p className="why" role="alert">
          <b>The documents changed while you were reviewing.</b> Check them
          again before you decide.
        </p>
        <span className="sp" />
        <button type="button" className="btn pri" onClick={refresh}>
          <ArrowClockwiseIcon size={16} aria-hidden="true" />
          Refresh application
        </button>
      </div>
    );
  }

  if (!state.pending) {
    const reviewer =
      app.reviewer && me && app.reviewer.id === me.id
        ? 'you'
        : app.reviewer?.name;
    const at = app.reviewed_at ? `, ${formatTime(app.reviewed_at)}` : '';
    const fresh = outcome?.type === 'done';
    if (app.status === 'approved') {
      const listed = app.listing_status === 'active';
      return (
        <div className="dbar">
          <p className="why" role={fresh ? 'status' : undefined}>
            <b>
              Approved{reviewer ? ` by ${reviewer}` : ''}
              {at}.
            </b>{' '}
            {fresh && 'Welcome credits added, owner notified. '}
            {listed ? 'Listed for shoppers.' : 'Not listed for shoppers yet.'}
            {typeof listing === 'string' &&
              listing !== 'idle' &&
              listing !== 'busy' && (
                <span className="ferr" role="alert">
                  {listing}
                </span>
              )}
          </p>
          <span className="sp" />
          {!listed && (
            <button
              type="button"
              className={cx(
                'btn',
                nextApp ? 'sec' : 'pri',
                listing === 'busy' && 'busy',
              )}
              disabled={listing === 'busy'}
              onClick={() => {
                setListing('busy');
                listForShoppers(queryClient, app).then(
                  () => setListing('idle'),
                  (error: unknown) =>
                    setListing(
                      error instanceof ApiError
                        ? error.message
                        : 'Listing failed. Try again.',
                    ),
                );
              }}
            >
              {listing !== 'busy' && (
                <StorefrontIcon size={16} aria-hidden="true" />
              )}
              {listing === 'busy' ? 'Listing' : 'List for shoppers'}
            </button>
          )}
          {next}
        </div>
      );
    }
    if (app.status === 'changes_requested') {
      return (
        <div className="dbar">
          <p className="why">
            <b>
              Sent back to {app.owner?.name ?? 'the owner'}
              {reviewer ? ` by ${reviewer}` : ''}
              {at}.
            </b>{' '}
            It moves to the top of Changes when the owner resubmits.
          </p>
          <span className="sp" />
          {next}
        </div>
      );
    }
    if (app.status === 'rejected') {
      return (
        <div className="dbar">
          <p className="why">
            <b>
              Rejected{reviewer ? ` by ${reviewer}` : ''}
              {at}.
            </b>{' '}
            The owner was told why and can apply again.
          </p>
          <span className="sp" />
          {next}
        </div>
      );
    }
    return (
      <div className="dbar">
        <p className="why">
          {app.status === 'draft'
            ? 'The owner hasn’t submitted this application yet.'
            : 'This store is inactive.'}
        </p>
      </div>
    );
  }

  const sending = outcome?.type === 'sending';
  const approving = sending && outcome.kind === 'approve';
  const busy = sending || Boolean(hold);
  const rejectBtn = (
    <button
      type="button"
      className="btn dout"
      disabled={busy}
      onClick={onReject}
    >
      <XIcon size={16} aria-hidden="true" />
      Reject
    </button>
  );

  if (outcome?.type === 'notApprovable') {
    const first = state.expired[0];
    return (
      <div className="dbar">
        <p className="why" role="alert">
          <b className="text-bad">Can&apos;t approve yet.</b>{' '}
          {first
            ? `The ${docNoun(first.document_type)} expired on ${formatDate(first.expires_on!)}. `
            : ''}
          Every document must be unexpired and checked.
        </p>
        <span className="sp" />
        {rejectBtn}
        <button
          type="button"
          className="btn pri"
          onClick={() => onChanges(first ? [first.id] : undefined)}
        >
          <ArrowCounterClockwiseIcon size={16} aria-hidden="true" />
          {first
            ? `Request a new ${first.document_type === 'government_id' ? 'ID' : docNoun(first.document_type)}`
            : 'Request changes'}
        </button>
      </div>
    );
  }

  if (outcome?.type === 'unknown') {
    return (
      <div className="dbar">
        <p className="why" role="alert">
          <b>We didn&apos;t hear back.</b>{' '}
          {outcome.checked
            ? 'Checked: it is still waiting, so nothing was decided.'
            : 'We couldn’t check where it stands either.'}
        </p>
        <span className="sp" />
        <button
          type="button"
          className="btn sec"
          onClick={() => setOutcome(app.id, undefined)}
        >
          Not now
        </button>
        <button
          type="button"
          className="btn pri"
          onClick={() => void sendDecision(queryClient, app, outcome.decision)}
        >
          <ArrowClockwiseIcon size={16} aria-hidden="true" />
          Send again
        </button>
      </div>
    );
  }

  return (
    <div className="dbar">
      <p className="why" aria-live="polite">
        {outcome?.type === 'error' ? (
          <span className="text-bad" role="alert">
            {outcome.message}
          </span>
        ) : hold ? (
          <>
            <TimerIcon className="tm" size={18} aria-hidden="true" />
            <b>
              Approving {app.name} in {left} s.
            </b>{' '}
            Nothing is sent until then, so Undo if something isn&apos;t right.
          </>
        ) : approving ? (
          <>
            <b>Approving {app.name}…</b> Adding welcome credits and notifying
            the owner.
          </>
        ) : state.expired.length ? (
          <span className="text-bad">
            {DOC_NAMES[state.expired[0]!.document_type]} expired. Approval needs
            every document unexpired.
          </span>
        ) : state.docs.some((d) => !d) ? (
          'A document is missing, so this can’t be approved yet.'
        ) : state.left ? (
          `${state.left} document${state.left === 1 ? '' : 's'} left to check.`
        ) : (
          'All 4 documents checked.'
        )}
      </p>
      <span className="sp" />
      {rejectBtn}
      <button
        type="button"
        className="btn sec"
        disabled={busy}
        onClick={() => onChanges()}
      >
        <ArrowCounterClockwiseIcon size={16} aria-hidden="true" />
        Request changes
      </button>
      {hold ? (
        <button
          type="button"
          className="btn pri undo"
          aria-label="Undo approval"
          style={holdStyle(hold.endsAt)}
          onClick={endHold}
        >
          Undo · {left}
        </button>
      ) : (
        <button
          type="button"
          className={cx('btn pri', approving && 'busy')}
          disabled={!state.canApprove || sending}
          onClick={onApprove}
        >
          {approving ? (
            'Approving'
          ) : (
            <>
              {state.canApprove ? (
                <CheckIcon size={16} aria-hidden="true" />
              ) : (
                <LockSimpleIcon size={16} aria-hidden="true" />
              )}
              Approve store
            </>
          )}
        </button>
      )}
    </div>
  );
}

export function Detail({
  id,
  docId,
  nextApp,
  onDoc,
  onNext,
  onBack,
  onReject,
  onChanges,
  onApprove,
}: {
  id: number;
  docId: number | undefined;
  nextApp: Application | undefined;
  onDoc: (id: number) => void;
  onNext: (id: number) => void;
  onBack: () => void;
  onReject: () => void;
  onChanges: (preselect?: number[]) => void;
  onApprove: () => void;
}) {
  const detail = useQuery(applicationQuery(id));
  const ticks = useReview((s) => s.ticks);
  const outcome = useReview((s) => s.outcomes[id]);
  const hold = useReview((s) => s.hold?.appId === id);
  const app = detail.data;

  if (detail.isError && !app) {
    const gone =
      detail.error instanceof ApiError && detail.error.status === 404;
    return (
      <section className="card adet" aria-labelledby="detail-h">
        <div className="empty m-auto" role="alert">
          <WarningIcon size={28} aria-hidden="true" />
          <h2 id="detail-h" className="h3">
            {gone
              ? 'This application no longer exists'
              : "The application didn't load"}
          </h2>
          <p>
            {gone ? 'The owner may have withdrawn it.' : detail.error.message}
          </p>
          <button
            type="button"
            className="btn sec sm"
            onClick={() => (gone ? onBack() : void detail.refetch())}
          >
            {gone ? 'Back to the queue' : 'Retry'}
          </button>
        </div>
      </section>
    );
  }
  if (!app) return <DetailSkeleton />;

  const status = STATUS[app.status] ?? STATUS.draft!;
  const state = reviewState(app, ticks);
  const owner = app.owner;
  // The last send-back, so the reviewer knows what the owner was asked to fix.
  const sentBack = (app.history ?? []).findLast(
    (h) => h.type === 'application' && h.to === 'changes_requested',
  );

  return (
    <section
      className="card adet"
      aria-labelledby="detail-h"
      aria-busy={detail.isFetching || undefined}
    >
      <div className="ahead">
        <StorePhoto app={app} width={96} />
        <div className="ah">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id="detail-h">{app.name}</h2>
            <PriceTag kind={status.kind} icon={status.icon}>
              {status.label}
            </PriceTag>
          </div>
          {app.submitted_at && (
            <span className="sub">
              Submitted {formatDayTime(app.submitted_at)}.
              {state.pending && ` Waiting ${formatAge(app.submitted_at)}.`}
            </span>
          )}
          <div className="afacts">
            <span className="af">
              <UserIcon size={16} aria-hidden="true" />
              <span className="vh">Owner: </span>
              <b>{owner?.name}</b>
            </span>
            <span className="af">
              <MapPinIcon size={16} aria-hidden="true" />
              <span className="vh">Area: </span>
              <b>
                {app.barangay}, {app.city}
              </b>
            </span>
            <span className="af">
              <PackageIcon size={16} aria-hidden="true" />
              <span className="vh">Parcel space: </span>
              <b>
                {app.parcel_capacity == null
                  ? 'Space not set'
                  : `${app.parcel_capacity} parcels`}
              </b>
            </span>
            <span className="af">
              <ClockIcon size={16} aria-hidden="true" />
              <span className="vh">Hours: </span>
              <b>{hoursSummary(app.hours)}</b>
            </span>
            {state.pending && (
              <span className="af">
                <FilesIcon size={16} aria-hidden="true" />
                <span className="vh">Documents: </span>
                <b className={cx(state.expired.length > 0 && 'text-bad')}>
                  {state.expired.length
                    ? `${state.expired.length} expired`
                    : `${DOC_TYPES.length - state.left} of 4 checked`}
                </b>
              </span>
            )}
          </div>
          {app.review_reason && !state.pending && (
            <p className="reason">
              <b>Reason the owner read:</b> {app.review_reason}
            </p>
          )}
          {state.pending && sentBack && (
            <p className="reason">
              <b>Resubmitted after changes:</b> {sentBack.reason}
            </p>
          )}
          <details className="more2">
            <summary>
              <CaretDownIcon size={14} aria-hidden="true" />
              Address, contact, history
            </summary>
            <dl className="dl">
              <dt>Address</dt>
              <dd>
                {app.address}, {app.barangay}, {app.city}
              </dd>
              <dt>Owner</dt>
              <dd>
                {owner?.name} · {owner?.email}
                {owner?.mobile_number ? ` · ${owner.mobile_number}` : ''}
              </dd>
              {(app.hours?.length ?? 0) > 0 && (
                <>
                  <dt>Hours</dt>
                  <dd>{app.hours!.map(hourLine).join(' · ')}</dd>
                </>
              )}
              <dt>History</dt>
              <dd>
                <ol className="hist">
                  {(app.history ?? []).map((h, i) => (
                    <li key={i}>
                      {h.occurred_at && (
                        <span>{formatDayTime(h.occurred_at)}</span>
                      )}{' '}
                      {h.type === 'listing' ? 'Listing ' : ''}
                      {(STATUS[h.to]?.label ?? h.to).toLowerCase()}
                      {h.actor ? ` by ${h.actor.name}` : ''}
                      {h.reason ? `: ${h.reason}` : ''}
                    </li>
                  ))}
                </ol>
              </dd>
            </dl>
          </details>
        </div>
      </div>
      <Viewer
        app={app}
        docId={docId}
        onDoc={onDoc}
        locked={outcome?.type === 'sending' || hold}
        inkStamp={outcome?.type === 'done'}
      />
      <DecisionBar
        app={app}
        nextApp={nextApp}
        onNext={onNext}
        onReject={onReject}
        onChanges={onChanges}
        onApprove={onApprove}
      />
    </section>
  );
}

export function DetailSkeleton() {
  return (
    <section
      className="card adet"
      aria-busy="true"
      aria-label="Loading the application"
    >
      <div className="ahead">
        <Skeleton width="96px" height={75} radius={12} />
        <div className="ah">
          <Skeleton width="40%" height={24} />
          <Skeleton width="60%" height={14} />
          <Skeleton width="80%" height={32} radius={10} />
        </div>
      </div>
      <div className="viewer">
        <div className="film">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={92} radius={12} />
          ))}
        </div>
        <div className="canvas">
          <Skeleton width="62%" height={420} radius={6} />
        </div>
      </div>
    </section>
  );
}
