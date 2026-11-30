import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import {
  ArrowClockwise,
  ChatCircleText,
  CheckCircle,
  Clock,
  EyeSlash,
  Info,
  LockSimple,
  Package,
  PencilSimple,
  WarningCircle,
  WifiSlash,
} from 'phosphor-react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppScreen } from '@/components/ui/app-screen';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { decide } from '@/stores/decision-store';
import { warn } from '@/stores/alert-store';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { useSession } from '@/features/auth/session-provider';
import { useOnline } from '@/features/booking/booking-ui';
import {
  bookingApi,
  BookingApiError,
  type Booking,
  type Rating,
} from '@/features/booking/booking-api';
import {
  COMMENT_MAX,
  EDIT_DAYS,
  editable,
  MessageNote,
  MetaLine,
  PinnedNote,
  shortDate,
  shortTime,
  Signboard,
  StarRow,
  VERDICTS,
} from './review-ui';

const SIGN = { className: 'bg-action-shopper', statusBar: 'light' } as const;

/** Server outcomes that replace the form until the shopper leaves. */
type Outcome = 'posted' | 'saved' | 'exists' | 'not-complete' | 'failed' | null;

const hintFor = (score: number) =>
  score && score <= 2
    ? 'Sorry it fell short. Saying what went wrong helps the store fix it.'
    : 'Rate the store and how it kept your parcels.';
const placeholderFor = (score: number) =>
  score && score <= 2
    ? 'What went wrong at the store?'
    : 'The wait, the counter, how your parcels were kept';
export function counterFor(length: number) {
  const left = COMMENT_MAX - length;
  if (left <= 100)
    return {
      near: true,
      text:
        left === 1
          ? copy('1 character left')
          : copy('{{n}} characters left', { n: left }),
    };
  if (length === 0)
    return { near: false, text: copy('Up to 1,000 characters') };
  return {
    near: false,
    text: `${length.toLocaleString('en-US')} / ${COMMENT_MAX.toLocaleString('en-US')}`,
  };
}

/**
 * "Rate your pickup". Everything shown is read from `GET /bookings/{id}`, whose `rating` is the
 * shopper's own; the score and text are a local draft until the server answers. Neither POST nor
 * PATCH is ever repeated on its own: a lost answer re-reads the booking first.
 */
export function ReviewScreen({
  id,
  initialScore = 0,
}: {
  id: number;
  initialScore?: number;
}) {
  const { user } = useSession();
  const account = user?.id ?? 0;
  const online = useOnline();
  const reduceMotion = useReduceMotion();
  const client = useQueryClient();
  const key = ['booking', account, id];
  const query = useQuery({
    queryKey: key,
    queryFn: () => bookingApi.detail(id),
    networkMode: 'online',
  });
  const b = query.data;
  const rating = b?.rating ?? null;

  const [score, setScore] = useState(initialScore);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  // A save the server refused for a closed window: shown final even if this clock disagrees.
  const [closed, setClosed] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [notice, setNotice] = useState('');
  // The last POST's answer was lost, so a 409 "already exists" means that attempt landed.
  const uncertain = useRef(false);
  const field = useRef<TextInput>(null);
  // A 422 is raised from the pinned button, so it is said there too, not only at the field.
  const invalid = (e: BookingApiError) => {
    const message = e.fields.comment?.[0] ?? e.fields.score?.[0] ?? e.message;
    setFieldError(message);
    warn(message, {
      sticky: true,
      action: { label: 'Go to review', onPress: () => field.current?.focus() },
    });
  };
  // The sign folds into the strip on the first star, once; reopening with a score skips it.
  const [entered] = useState(initialScore > 0);

  const saveRating = (saved: Rating) => {
    client.setQueryData<Booking>(
      key,
      (old) => old && { ...old, rating: saved },
    );
    void client.invalidateQueries({ queryKey: key });
    void client.invalidateQueries({ queryKey: ['bookings', account] });
    if (b)
      void client.invalidateQueries({
        queryKey: ['store-ratings', b.store_id],
      });
  };
  const body = { score, comment: text };

  const post = useMutation({
    mutationFn: () => bookingApi.rate(id, body),
    onSuccess: (saved) => {
      uncertain.current = false;
      saveRating(saved);
      setOutcome('posted');
    },
    onError: async (error) => {
      const e = error as BookingApiError;
      if (e.code === 'RATING_ALREADY_EXISTS') {
        // After a lost answer this is our own review arriving, not someone else's.
        const ours = uncertain.current;
        uncertain.current = false;
        await query.refetch();
        void client.invalidateQueries({ queryKey: ['bookings', account] });
        setOutcome(ours ? 'posted' : 'exists');
      } else if (e.code === 'RATING_BOOKING_INCOMPLETE') {
        void query.refetch();
        setOutcome('not-complete');
      } else if (e.uncertain) {
        uncertain.current = true;
        setOutcome('failed');
      } else if (e.status === 422) invalid(e);
      else setNotice(e.message);
    },
  });
  const save = useMutation({
    mutationFn: () => bookingApi.editRating(id, body),
    onSuccess: (saved) => {
      saveRating(saved);
      setEditing(false);
      setOutcome('saved');
    },
    onError: async (error) => {
      const e = error as BookingApiError;
      if (e.code === 'RATING_EDIT_WINDOW_EXPIRED') {
        setClosed(true);
        setEditing(false);
        void query.refetch();
      } else if (e.code === 'RATING_NOT_FOUND') {
        // Nothing to edit after all: the draft stays, and Post sends it as a new review.
        setEditing(false);
        void query.refetch();
      } else if (e.uncertain) {
        // Read the stored review before offering Save again; never resend on our own.
        const fresh = (await query.refetch()).data?.rating;
        if (
          fresh &&
          fresh.score === score &&
          (fresh.comment ?? '') === text.trim()
        ) {
          setEditing(false);
          setOutcome('saved');
        } else
          setNotice(
            copy(
              "We couldn't confirm your changes were saved. Your edits are kept; check your connection, then save again.",
            ),
          );
      } else if (e.status === 422) invalid(e);
      else setNotice(e.message);
    },
  });
  const busy = post.isPending || save.isPending;

  function send() {
    setFieldError('');
    setNotice('');
    if (editing) save.mutate();
    else post.mutate();
  }
  // Try again after a lost answer: re-read first, and post only if no review arrived.
  const [checking, setChecking] = useState(false);
  async function retry() {
    setChecking(true);
    const fresh = await query.refetch();
    setChecking(false);
    if (fresh.data?.rating) {
      uncertain.current = false;
      setOutcome('posted');
    } else if (!fresh.error) {
      setOutcome(null);
      send();
    }
  }

  // The "Review updated" line stays for the toast's time, then the page is plain "Your review".
  useEffect(() => {
    if (outcome !== 'saved') return;
    AccessibilityInfo.announceForAccessibility(copy('Review updated'));
    const timer = setTimeout(() => setOutcome(null), theme.motion.toast);
    return () => clearTimeout(timer);
  }, [outcome]);

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(`/shopper/bookings/${id}`);
  }, [id]);
  const form =
    !!b && !rating && outcome !== 'exists' && outcome !== 'not-complete';
  const dirty =
    !busy &&
    (editing
      ? !!rating && (score !== rating.score || text !== (rating.comment ?? ''))
      : form && (score > 0 || text.trim() !== ''));
  const back = useCallback(() => {
    if (!dirty) return leave();
    decide({
      title: editing ? 'Leave without saving?' : 'Leave without posting?',
      message: editing
        ? 'Your changes will be lost. Your posted review stays as it is.'
        : copy(
            'Your {{n}}-star rating and review will be lost. You can still rate this booking later.',
            { n: score },
          ),
      record: copy('{{word}} · Not posted', {
        word: copy(VERDICTS[score] ?? ''),
      }),
      icon: WarningCircle,
      confirmLabel: 'Discard and leave',
      cancelLabel: 'Keep writing',
      onConfirm: leave,
    });
  }, [dirty, editing, leave, score]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (busy) return true;
        back();
        return true;
      });
      return () => sub.remove();
    }, [back, busy]),
  );

  const toBooking = <AppButton label="Back to booking" onPress={leave} />;

  // ---- loading and load-error: no booking to rate against yet
  if (!b) {
    const paused = query.fetchStatus === 'paused';
    if (query.isPending && !paused)
      return (
        <AppScreen
          testID="review-loading"
          inset={{ className: 'bg-disabled-surface', statusBar: 'dark' }}
          footer={<AppButton label="Post review" disabled onPress={() => {}} />}
        >
          <Signboard
            variant="skeleton"
            title=""
            booking={undefined}
            onBack={leave}
          />
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            className="mt-auto gap-4 pb-2 pt-6"
          >
            <View className="h-6 w-3/5 rounded-control bg-disabled-surface" />
            <View className="flex-row justify-between">
              {[1, 2, 3, 4, 5].map((n) => (
                <View
                  key={n}
                  className="h-prominent w-prominent rounded-pill bg-disabled-surface"
                />
              ))}
            </View>
          </View>
        </AppScreen>
      );
    return (
      <AppScreen
        testID="review-load-error"
        inset={{ className: 'bg-photo-well', statusBar: 'dark' }}
        footer={
          <AppButton
            label="Try again"
            icon={ArrowClockwise}
            loading={query.isFetching && !paused}
            onPress={() => void query.refetch()}
          />
        }
      >
        <Signboard
          variant="blank"
          title="Rate your pickup"
          booking={undefined}
          onBack={leave}
        />
        <MessageNote
          tone="danger"
          icon={WifiSlash}
          iconColor={theme.color.status.danger.foreground}
          pinColor={theme.color.text.secondary}
          title="Couldn't load this booking."
          body={
            paused || !online
              ? copy("You're offline. Reconnect, then try again.")
              : query.error instanceof BookingApiError &&
                  query.error.status === 404
                ? copy("This booking isn't in your account.")
                : copy('Check your connection and try again.')
          }
        />
      </AppScreen>
    );
  }

  // ---- exists / not-complete: the server refused this review
  if (
    outcome === 'exists' ||
    (!rating && (outcome === 'not-complete' || b.status !== 'completed'))
  )
    return (
      <AppScreen
        testID={`review-${outcome === 'exists' ? 'exists' : 'not-complete'}`}
        inset={SIGN}
        footer={toBooking}
      >
        <Signboard
          variant="tall"
          title="Rate your pickup"
          booking={b}
          onBack={leave}
        />
        {outcome === 'exists' ? (
          <MessageNote
            tone="ok"
            icon={ChatCircleText}
            iconColor={theme.color.action.shopper}
            pinColor={theme.color.text.secondary}
            title="You already reviewed this booking."
            body={copy(
              'A review for Booking #{{id}} was posted earlier, so this one was not sent. Each booking gets one review.',
              { id },
            )}
          />
        ) : (
          <MessageNote
            tone="warn"
            icon={Clock}
            iconColor={theme.booking.color.scheduled}
            pinColor={theme.booking.color.scheduled}
            title="This booking isn't complete yet."
            body={copy(
              'You can rate the store once every parcel in the booking reaches its final state.',
            )}
          />
        )}
      </AppScreen>
    );

  // ---- posted / yours / saved / final: the stored review, pinned to the sign
  if (rating && !editing) {
    const final = closed || !editable(rating);
    const until = copy('You can edit it until {{when}}.', {
      when: shortTime(rating.editable_until),
    });
    const edit = () => {
      setScore(rating.score);
      setText(rating.comment ?? '');
      setFieldError('');
      setNotice('');
      setOutcome(null);
      setEditing(true);
    };
    const days = Math.round(
      (Date.parse(rating.editable_until) -
        Date.parse(rating.created_at ?? '')) /
        86400000,
    );
    return (
      <AppScreen
        testID={`review-${final ? 'final' : outcome === 'posted' ? 'posted' : outcome === 'saved' ? 'saved' : 'yours'}`}
        inset={SIGN}
        footer={
          <View className="gap-2">
            {outcome === 'saved' ? (
              <View className="flex-row items-center gap-3 rounded-card bg-ink-primary px-4 py-3">
                <CheckCircle
                  size={theme.icon.medium}
                  color={theme.color.state.selected.surface}
                />
                <Text className="text-ink-action type-label">
                  Review updated
                </Text>
              </View>
            ) : null}
            {final || outcome === 'posted' ? toBooking : null}
            {!final ? (
              <AppButton
                label="Edit review"
                icon={PencilSimple}
                variant={outcome === 'posted' ? 'ghost' : 'secondary'}
                onPress={edit}
              />
            ) : null}
          </View>
        }
      >
        <Signboard
          variant="tall"
          title={outcome === 'posted' ? 'Review posted' : 'Your review'}
          booking={b}
          onBack={leave}
        />
        <PinnedNote rating={rating} final={final} />
        <View className="gap-3 pt-6">
          {outcome === 'posted' && !final ? (
            <View className="gap-1">
              <Text
                accessibilityRole="header"
                translate={false}
                className="text-ink-primary type-display"
              >
                {copy('Salamat, {{name}}!', {
                  name: rating.shopper?.first_name ?? '',
                })}
              </Text>
              <Text
                translate={false}
                className="text-ink-secondary type-body-shopper"
              >
                {copy('Your review of {{store}} is posted.', {
                  store: b.store?.name ?? '',
                })}
              </Text>
            </View>
          ) : null}
          {final ? (
            <View className="flex-row items-start gap-3 rounded-panel bg-panel-shopper px-4 py-3">
              <LockSimple
                size={theme.icon.medium}
                color={theme.color.text.secondary}
              />
              <View className="min-w-0 flex-1 gap-1">
                <Text className="text-ink-primary type-label">
                  This review is final
                </Text>
                <Text
                  translate={false}
                  className="text-ink-secondary type-caption"
                >
                  {copy(
                    'Reviews can be changed for {{days}} days. This one was posted {{date}} and can no longer be edited.',
                    { days, date: shortDate(rating.created_at) },
                  )}
                </Text>
              </View>
            </View>
          ) : (
            <MetaLine icon={Clock}>{until}</MetaLine>
          )}
          {!online ? (
            <MetaLine icon={WifiSlash}>
              {copy("You're offline. This is your review as last loaded.")}
            </MetaLine>
          ) : null}
          {!final && outcome !== 'posted' ? (
            <MetaLine icon={EyeSlash}>
              {copy(
                'Shoppers see it without your name. The store sees {{name}}.',
                {
                  name: rating.shopper
                    ? `${rating.shopper.first_name} ${rating.shopper.last_initial}`
                    : '',
                },
              )}
            </MetaLine>
          ) : null}
        </View>
      </AppScreen>
    );
  }

  // ---- the form: empty, filled, low, stars-only, limit, posting, failed, offline, editing
  const name = user?.shopper_profile?.display_name ?? '';
  const trust = (
    <View className="flex-row items-start gap-2">
      <EyeSlash size={theme.icon.medium} color={theme.color.text.secondary} />
      <Text
        translate={false}
        className="flex-1 text-ink-secondary type-caption"
      >
        {copy("Shoppers won't see your name. The store sees")}{' '}
        <Text
          translate={false}
          className="font-jakarta-semibold text-ink-primary"
        >
          {name}
        </Text>
        .
      </Text>
    </View>
  );
  const helper = (icon: typeof Info, message: string) => {
    const Icon = icon;
    return (
      <View
        nativeID="post-help"
        className="flex-row items-center justify-center gap-2"
      >
        <Icon size={theme.icon.small} color={theme.color.text.secondary} />
        <Text className="text-center text-ink-secondary type-caption">
          {message}
        </Text>
      </View>
    );
  };
  const failed = outcome === 'failed';
  const footer = (
    <View className="gap-2">
      {failed ? (
        <View
          accessibilityRole="alert"
          className="flex-row items-start gap-3 rounded-panel bg-danger-surface px-4 py-3"
        >
          <WarningCircle
            size={theme.icon.medium}
            color={theme.color.status.danger.foreground}
          />
          <View className="min-w-0 flex-1 gap-1">
            <Text className="text-danger-foreground type-label">
              {"We couldn't confirm your review was posted."}
            </Text>
            <Text className="text-ink-secondary type-caption">
              {
                "Your stars and text are kept. If it already went through, we'll show it."
              }
            </Text>
          </View>
        </View>
      ) : null}
      {notice ? (
        <Text
          accessibilityRole="alert"
          translate={false}
          className="text-danger-foreground type-caption"
        >
          {notice}
        </Text>
      ) : null}
      {trust}
      {!online
        ? helper(WifiSlash, "You're offline. Reconnect to post.")
        : !score
          ? helper(Info, 'Choose a star rating to post.')
          : null}
      <AppButton
        label={
          busy
            ? editing
              ? 'Saving changes'
              : 'Posting review'
            : failed
              ? 'Try again'
              : editing
                ? 'Save changes'
                : 'Post review'
        }
        icon={failed ? ArrowClockwise : undefined}
        loading={busy || checking}
        disabled={!online || !score}
        accessibilityHint={
          !online
            ? copy("You're offline. Reconnect to post.")
            : !score
              ? copy('Choose a star rating to post.')
              : undefined
        }
        onPress={failed ? () => void retry() : send}
        testID="review-submit"
      />
      {editing ? (
        <AppButton
          label="Cancel"
          variant="ghost"
          disabled={busy}
          onPress={() => {
            setEditing(false);
            setNotice('');
            setFieldError('');
          }}
        />
      ) : null}
    </View>
  );

  if (!score)
    return (
      <AppScreen testID="review-empty" inset={SIGN} footer={footer}>
        <View className="grow gap-6">
          <Signboard
            variant="tall"
            title="Rate your pickup"
            booking={b}
            onBack={back}
          />
          <View className="gap-2">
            {b.completed_at ? (
              <MetaLine icon={CheckCircle}>
                {copy('Completed {{when}}', {
                  when: shortTime(b.completed_at),
                })}
              </MetaLine>
            ) : null}
            <MetaLine icon={Package}>
              {b.parcel_summary?.claimed === 1
                ? copy('1 parcel claimed')
                : copy('{{count}} parcels claimed', {
                    count: b.parcel_summary?.claimed ?? 0,
                  })}
            </MetaLine>
          </View>
          <View className="mt-auto gap-4 pb-2">
            <View className="gap-1">
              <Text
                accessibilityRole="header"
                className="text-ink-primary type-auth-title"
              >
                How was your pickup?
              </Text>
              <Text className="text-ink-secondary type-caption">
                {hintFor(0)}
              </Text>
            </View>
            <StarRow score={0} onChange={setScore} />
            <Text
              accessibilityLiveRegion="polite"
              className="text-ink-secondary type-caption"
            >
              Tap a star to rate
            </Text>
          </View>
        </View>
      </AppScreen>
    );

  const count = counterFor(text.length);
  const enter =
    !entered && !reduceMotion && !editing
      ? FadeInDown.duration(theme.motion.enter)
      : undefined;
  return (
    <AppScreen
      testID={editing ? 'review-editing' : 'review-form'}
      inset={SIGN}
      headerBleed
      header={
        <Signboard
          variant="compact"
          title={editing ? 'Edit your review' : 'Rate your pickup'}
          booking={b}
          onBack={back}
        />
      }
      footer={footer}
    >
      <View className="gap-6 py-4">
        <Animated.View entering={enter} className="gap-3">
          <View
            accessibilityLiveRegion="polite"
            className="min-h-12 flex-row flex-wrap items-baseline gap-3"
          >
            <Text className="text-ink-primary type-credit-count">
              {VERDICTS[score] ?? ''}
            </Text>
            <Text
              translate={false}
              className="font-jakarta-semibold text-body-shopper text-ink-secondary"
            >
              {copy('{{n}} of 5', { n: score })}
            </Text>
          </View>
          <StarRow score={score} onChange={setScore} disabled={busy} />
          <Text className="text-ink-secondary type-caption">
            {hintFor(score)}
          </Text>
        </Animated.View>
        <Animated.View entering={enter} className="gap-4">
          <View className="gap-2">
            <View className="flex-row items-baseline justify-between gap-2">
              <Text
                nativeID="comment-label"
                className="text-ink-primary type-label"
              >
                Your review
              </Text>
              <Text className="text-ink-secondary type-caption">Optional</Text>
            </View>
            <TextInput
              ref={field}
              accessibilityLabel={copy('Your review')}
              accessibilityLabelledBy="comment-label"
              accessibilityHint={copy(count.text)}
              value={text}
              onChangeText={(value) => {
                setText(value);
                setFieldError('');
              }}
              editable={!busy}
              multiline
              maxLength={COMMENT_MAX}
              placeholder={copy(placeholderFor(score))}
              placeholderTextColor={theme.color.text.secondary}
              selectionColor={theme.color.action.shopper}
              textAlignVertical="top"
              testID="review-comment"
              className={`max-h-multiline-max min-h-multiline-min rounded-card border px-4 py-3 text-ink-primary type-body-shopper ${busy ? 'border-border bg-disabled-surface' : fieldError ? 'border-danger-foreground bg-surface' : 'border-border-field bg-surface'}`}
            />
            {fieldError ? (
              <Text
                accessibilityLiveRegion="polite"
                translate={false}
                className="text-danger-foreground type-caption"
              >
                {fieldError}
              </Text>
            ) : null}
            <View className="flex-row items-start justify-between gap-3">
              <Text className="min-w-0 flex-1 text-ink-secondary type-metadata">
                {editing
                  ? ''
                  : copy('You can change it for {{days}} days after posting.', {
                      days: EDIT_DAYS,
                    })}
              </Text>
              <Text
                translate={false}
                className={`type-metadata ${count.near ? 'font-jakarta-semibold text-booking-scheduled' : 'text-ink-secondary'}`}
              >
                {count.text}
              </Text>
            </View>
          </View>
          {editing && rating ? (
            <View className="flex-row items-start gap-3 rounded-panel bg-warning-surface px-4 py-3">
              <Clock
                size={theme.icon.medium}
                color={theme.booking.color.scheduled}
              />
              <Text
                translate={false}
                className="min-w-0 flex-1 text-ink-primary type-caption"
              >
                {copy(
                  'Editable until {{when}}. After that, this review is final.',
                  {
                    when: shortTime(rating.editable_until),
                  },
                )}
              </Text>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </AppScreen>
  );
}
