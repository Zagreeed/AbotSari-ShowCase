import { useState, type ComponentType } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import {
  CaretDown,
  CaretUp,
  Check,
  Flag,
  Package,
  PaperPlaneTilt,
  QrCode,
  Storefront,
  Wallet,
  X,
  type IconProps,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import type { Booking } from './booking-api';
import { DecorIcon, useStackedRows } from './booking-ui';
import { methodName, philippineTime } from './draft';
import { isWallet } from './wallets';

export type StageKey =
  'booked' | 'accepted' | 'paid' | 'ready' | 'done' | 'ended';
export type StageState = 'done' | 'current' | 'upcoming' | 'ended';
export type Stage = {
  key: StageKey;
  /** One word under the node. */
  label: string;
  /** What the caption and the expanded list lead with. */
  title: string;
  description: string;
  /** The server's own timestamp for this stage, when it has one. */
  at?: string | null;
  state: StageState;
  icon: ComponentType<IconProps>;
};

/**
 * On-Demand with every COD parcel Deferred: nothing is paid before activation, the store fronts
 * the courier, and the fee is handed over in cash at the claim. Read from the server's own field,
 * the same one the request-sent screen uses — never from anything the wizard remembers.
 */
const settlesAtClaim = (b: Booking) =>
  b.booking_type === 'on_demand' && b.service_fee_payment_method === 'cash';

/** The earliest moment the store took custody of any parcel, from the parcels' own stamps. */
function firstReceipt(b: Booking) {
  const stamps = (b.parcels ?? [])
    .map((p) => p.received_at)
    .filter((at): at is string => !!at)
    .sort((a, z) => Date.parse(a) - Date.parse(z));
  return stamps[0] ?? null;
}

const endings: Record<
  string,
  {
    label: string;
    title: string;
    description: string;
    at: (b: Booking) => string | null | undefined;
  }
> = {
  declined: {
    label: 'Declined',
    title: 'The store declined your request',
    description: 'Its reason is below.',
    at: (b) => b.declined_at,
  },
  cancelled: {
    label: 'Cancelled',
    title: 'This booking was cancelled',
    description: 'Its details are below.',
    at: (b) => b.cancelled_at,
  },
  expired: {
    label: 'Expired',
    title: 'This request expired',
    description: 'It ended before it was completed.',
    at: (b) => b.expired_at,
  },
};

/**
 * Where a booking is in its life, as stages the shopper can read at a glance. Every stage is
 * anchored to a server field: the status decides which stage is current, and a stage's time is
 * only ever the server's own timestamp. Nothing here is inferred from elapsed time.
 *
 * `focus` is the stage the caption talks about: the current one, the ending of a booking that
 * ended, or the last stage of a completed one. It is null only for a status this build does not
 * know, which is never dressed up as progress.
 */
export function bookingStages(b: Booking): {
  stages: Stage[];
  focus: Stage | null;
} {
  const walkIn = b.booking_type === 'walk_in';
  const cash = b.service_fee_payment_method === 'cash';
  // A wallet is only named once the server has said which one; before that, both are possible.
  const wallet = isWallet(b.service_fee_payment_method)
    ? b.service_fee_payment_method
    : null;
  const many = (b.parcel_summary?.total ?? b.parcels?.length ?? 1) > 1;
  const reviewing = !!b.payment_review_state?.is_paused;
  const dueAt = b.payment_correction_due_at ?? b.payment_due_at;
  const held = b.parcel_summary?.received ?? 0;
  const moved = held + (b.parcel_summary?.claimed ?? 0);
  const pending = b.status === 'pending';
  const paying = b.status === 'payment_required';
  const plan: Omit<Stage, 'state'>[] = [
    {
      key: 'booked',
      label: 'Booked',
      title: walkIn ? 'Booking QR ready' : 'Request sent',
      description: walkIn
        ? 'Show it at the store before it expires.'
        : b.booking_type === 'on_demand'
          ? 'Contact your courier yourself to redirect the parcel.'
          : 'Your booking details are saved.',
      at: b.created_at,
      icon: walkIn ? QrCode : PaperPlaneTilt,
    },
    {
      key: 'accepted',
      label: 'Accepted',
      title: !pending
        ? 'Store accepted'
        : walkIn
          ? 'Show your booking QR at the store'
          : b.booking_type === 'on_demand'
            ? 'Waiting for the store'
            : 'The store reviews your request',
      description: walkIn
        ? 'The owner scans it to accept your request.'
        : 'The store can accept or decline it.',
      at: b.accepted_at,
      icon: Storefront,
    },
    ...(settlesAtClaim(b)
      ? []
      : [
          {
            key: 'paid' as const,
            label: 'Paid',
            title: paying
              ? reviewing
                ? 'The store is checking your payment'
                : cash
                  ? 'Pay at the counter'
                  : 'Pay the service fee online'
              : b.activated_at
                ? 'Payment confirmed'
                : cash
                  ? 'Pay at the counter'
                  : 'Pay the service fee online',
            description:
              paying && reviewing
                ? 'The payment timer is paused while it checks.'
                : paying && dueAt
                  ? copy('Pay before {{time}}.', {
                      time: philippineTime(dueAt),
                    })
                  : cash
                    ? 'You have 30 minutes once the store accepts.'
                    : wallet
                      ? copy('With {{method}}, once the store accepts.', {
                          method: methodName(wallet),
                        })
                      : 'By e-wallet, once the store accepts.',
            at: b.activated_at,
            icon: Wallet,
          },
        ]),
    {
      key: 'ready',
      label: 'Ready',
      title: moved
        ? many
          ? 'Parcels arriving at the store'
          : 'Parcel received'
        : many
          ? 'Waiting for your parcels'
          : 'Waiting for your parcel',
      description: moved
        ? copy('{{count}} of {{total}} received.', {
            count: moved,
            total: b.parcel_summary?.total ?? moved,
          })
        : 'You will see it here as soon as the store receives it.',
      at: firstReceipt(b),
      icon: Package,
    },
    {
      key: 'done',
      label: 'Done',
      title:
        b.status === 'completed'
          ? 'Booking complete'
          : held
            ? 'Ready for pickup'
            : 'Pick up your parcel',
      description:
        b.status === 'completed'
          ? 'Every parcel has reached its final state.'
          : settlesAtClaim(b)
            ? 'Show your claim QR, then pay the service fee and COD in cash.'
            : (b.parcels ?? []).some(
                  (p) =>
                    p.deferred_cod?.status === 'pending' ||
                    p.deferred_cod?.status === 'paid_by_store' ||
                    p.deferred_cod?.status === 'defaulted',
                )
              ? 'Show your claim QR, then pay back the COD in cash.'
              : 'Show your claim QR at the store to collect it.',
      at: b.completed_at,
      icon: Flag,
    },
  ];
  const index = (key: StageKey) => plan.findIndex((stage) => stage.key === key);
  const ending = endings[b.status];
  if (ending) {
    // An ended booking keeps the stages it actually reached — each one proven by its timestamp —
    // and then the ending itself. Nothing after it is drawn as still to come.
    const reached: Stage[] = [];
    for (const stage of plan) {
      if (!stage.at) break;
      reached.push({ ...stage, state: 'done' });
    }
    const ended: Stage = {
      key: 'ended',
      label: ending.label,
      title: ending.title,
      description: ending.description,
      at: ending.at(b),
      state: 'ended',
      icon: X,
    };
    return { stages: [...reached, ended], focus: ended };
  }
  const current =
    b.status === 'pending'
      ? index('accepted')
      : b.status === 'payment_required'
        ? index('paid')
        : b.status === 'active'
          ? index(moved ? 'done' : 'ready')
          : b.status === 'completed'
            ? plan.length
            : -1;
  if (current < 0)
    return {
      stages: plan.map((stage, i) => ({
        ...stage,
        state: i === 0 ? 'done' : 'upcoming',
      })),
      focus: null,
    };
  const stages = plan.map((stage, i): Stage => ({
    ...stage,
    state: i < current ? 'done' : i === current ? 'current' : 'upcoming',
  }));
  return {
    stages,
    focus: stages[Math.min(current, stages.length - 1)] ?? null,
  };
}

const NODE = {
  done: {
    fill: 'bg-action-shopper',
    color: theme.color.text.onAction,
    text: 'text-ink-primary',
  },
  current: {
    fill: 'border-2 border-action-shopper bg-surface',
    color: theme.color.action.shopper,
    text: 'font-jakarta-semibold text-action-shopper',
  },
  upcoming: {
    fill: 'bg-booking-muted',
    color: theme.color.text.secondary,
    text: 'text-ink-secondary',
  },
  ended: {
    fill: 'bg-danger-fill',
    color: theme.color.text.onAction,
    text: 'font-jakarta-semibold text-danger-foreground',
  },
} as const;

const STATE_WORDS: Record<StageState, string> = {
  done: 'done',
  current: 'in progress',
  upcoming: 'not started',
  ended: 'ended',
};

/** The rule between two stages takes the tone of the stage it leads into. */
const segmentTone = (next?: Stage) =>
  !next || next.state === 'upcoming'
    ? 'bg-booking-muted'
    : next.state === 'ended'
      ? 'bg-danger-surface'
      : 'bg-action-shopper';

function Node({ stage, size }: { stage: Stage; size: 'track' | 'list' }) {
  const tone = NODE[stage.state];
  const Glyph =
    stage.state === 'done' ? Check : stage.state === 'ended' ? X : stage.icon;
  return (
    <View
      className={`shrink-0 items-center justify-center rounded-pill ${size === 'track' ? 'h-8 w-8' : 'h-6 w-6'} ${tone.fill}`}
    >
      <DecorIcon icon={Glyph} size={theme.icon.small} color={tone.color} />
    </View>
  );
}

/**
 * The booking's progress, pinned above every booking status screen and the request-sent
 * confirmation, so where the booking stands is never scrolled out of view.
 *
 * Collapsed, it is one row of stages and the sentence about the current one. "All steps" opens the
 * whole list: each stage's time once the server has one, and what it involves until then. Stage
 * labels sit under the nodes only while five of them fit their columns (60pt each at 360pt, and
 * the widest label is 59pt); below that the sentence carries the stage on its own.
 */
export function BookingTracker({ booking }: { booking: Booking }) {
  const { stages, focus } = bookingStages(booking);
  const [open, setOpen] = useState(false);
  const labels = !useStackedRows();
  const reduced = useReduceMotion();
  const position = focus ? stages.indexOf(focus) + 1 : 1;
  const summary = !focus
    ? copy('Booking progress unavailable.')
    : focus.state === 'ended'
      ? copy('Booking progress: ended. {{title}}.', {
          title: copy(focus.title),
        })
      : booking.status === 'completed'
        ? copy('Booking progress: all {{total}} steps done.', {
            total: stages.length,
          })
        : copy(
            'Booking progress: step {{index}} of {{total}}, {{title}}, {{state}}.',
            {
              index: position,
              total: stages.length,
              title: copy(focus.title),
              state: copy(STATE_WORDS[focus.state]),
            },
          );
  return (
    <View className="gap-3 rounded-panel border border-booking-storeBorder bg-surface p-3">
      <View
        accessible
        accessibilityLabel={summary}
        className="flex-row items-start"
      >
        {stages.map((stage, i) => (
          <View key={stage.key} className="min-w-0 flex-1 items-center gap-1">
            <View className="w-full flex-row items-center">
              {/* The outer halves of the end nodes stay blank, so the run is centred on its
                  columns rather than on the rules. */}
              <View
                className={`h-1 flex-1 rounded-pill ${i === 0 ? '' : segmentTone(stage)}`}
              />
              <Node stage={stage} size="track" />
              <View
                className={`h-1 flex-1 rounded-pill ${i === stages.length - 1 ? '' : segmentTone(stages[i + 1])}`}
              />
            </View>
            {labels ? (
              <Text
                className={`text-center type-metadata ${NODE[stage.state].text}`}
              >
                {stage.label}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
      <View className="flex-row items-center gap-2">
        <View accessibilityLiveRegion="polite" className="min-w-0 flex-1 gap-1">
          <Text className="font-jakarta-semibold text-label text-ink-primary">
            {focus?.title ?? 'Status unavailable'}
          </Text>
          <Text className="text-ink-secondary type-caption">
            {focus?.description ??
              'Refresh to see its latest status, or update AbotSari.'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={open ? 'Hide all steps' : 'Show all steps'}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((value) => !value)}
          className="min-h-target min-w-target shrink-0 flex-row items-center justify-center gap-1 rounded-pill px-2 active:opacity-70"
        >
          <Text className="font-jakarta-semibold text-action-shopper type-label">
            {open ? 'Hide' : 'All steps'}
          </Text>
          <DecorIcon
            icon={open ? CaretUp : CaretDown}
            size={theme.icon.small}
            color={theme.color.action.shopper}
          />
        </Pressable>
      </View>
      {open ? (
        <Animated.View
          entering={reduced ? undefined : FadeIn.duration(theme.motion.state)}
          className="border-t border-border pt-3"
        >
          {stages.map((stage, i) => {
            const last = i === stages.length - 1;
            return (
              <View
                key={stage.key}
                accessible
                accessibilityLabel={copy('{{title}}, {{state}}. {{detail}}', {
                  title: copy(stage.title),
                  state: copy(STATE_WORDS[stage.state]),
                  detail:
                    stage.at && stage.state !== 'upcoming'
                      ? philippineTime(stage.at)
                      : copy(stage.description),
                })}
                className="flex-row gap-3"
              >
                <View className="items-center">
                  <Node stage={stage} size="list" />
                  {last ? null : (
                    <View
                      className={`w-1 flex-1 rounded-pill ${segmentTone(stages[i + 1])}`}
                    />
                  )}
                </View>
                <View className={`min-w-0 flex-1 gap-1 ${last ? '' : 'pb-3'}`}>
                  <Text
                    className={`font-jakarta-semibold text-label ${stage.state === 'upcoming' ? 'text-ink-secondary' : 'text-ink-primary'}`}
                  >
                    {stage.title}
                  </Text>
                  <Text
                    translate={!(stage.at && stage.state !== 'upcoming')}
                    className="tabular-nums text-ink-secondary type-caption"
                  >
                    {stage.at && stage.state !== 'upcoming'
                      ? philippineTime(stage.at)
                      : stage.description}
                  </Text>
                </View>
              </View>
            );
          })}
        </Animated.View>
      ) : null}
    </View>
  );
}
