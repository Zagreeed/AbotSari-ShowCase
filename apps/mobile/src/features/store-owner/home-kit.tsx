import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import {
  ArrowClockwise,
  ArrowRight,
  CaretRight,
  Check,
  CheckCircle,
  Clock,
  Coins,
  Lock,
  Package,
  Tag,
  Truck,
  Wallet,
  WarningCircle,
} from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { DoorSign } from '@/components/ui/storefront';
import {
  AmountTag,
  GroupHead,
  TicketTear,
  useNarrow,
} from '@/components/ui/tab-kit';
import { Valance } from '@/components/ui/valance';
import { Swing } from '@/features/auth/components/auth-sign';
import {
  BottleCap,
  Clothesline,
  Hidden,
  Hung,
  isBookingType,
  ParcelBox,
  Stamp,
} from '@/features/booking/booking-line';
import { DecorIcon } from '@/features/booking/booking-ui';
import { Bunting } from '@/features/welcome/duo-awning';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { Pushpin } from './journey/journey-kit';
import { capacity, signFor, type Availability } from './owner-home';

/**
 * Home's counter objects ("Harap ng Tindahan", redesign/tab-pages.html): the stoop under the awning,
 * the lead as a shop sign, the three bins on the counter ledge, the shelf card and the two health
 * tickets. Every count they draw is the server's; a count that did not load is a dash, never 0.
 */

const color = theme.color;
const kraft = color.decor.kraft;
const owner = color.text.ownerAccent;

// --- The stoop: banderitas while bookable, today's hours, the door sign ---

export function HomeStoop({
  availability,
  hours,
  onDoor,
}: {
  /** Undefined while the store is still loading: the door is a dashed blank. */
  availability?: Availability;
  hours: string | null;
  onDoor: () => void;
}) {
  const sign = availability ? signFor(availability) : null;
  const caption = sign ? copy(sign.label) : '';
  return (
    <View className="flex-row items-start justify-between gap-3">
      <View
        className={`min-w-0 flex-1 ${availability?.is_bookable ? 'pt-10' : 'pt-3'}`}
      >
        {/* Up only while the server says the store takes bookings; the door hangs beside them. */}
        {availability?.is_bookable ? <Bunting compact /> : null}
        <View className="flex-row items-center gap-1">
          <DecorIcon icon={Clock} size={theme.icon.small} color={owner} />
          <Text className="text-ink-secondary type-metadata">Today</Text>
        </View>
        <Text
          translate={false}
          className={`font-jakarta-extrabold type-card-title ${sign ? 'text-ink-primary' : 'text-ink-secondary'}`}
        >
          {sign ? (hours ?? copy('Not set')) : '…'}
        </Text>
      </View>
      {sign ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy('{{word}}, {{caption}}. Opens My store', {
            word: sign.open ? 'Bukas' : 'Sarado',
            caption,
          })}
          onPress={onDoor}
          className="mr-2 active:opacity-80"
        >
          <DoorSign kind={sign.open ? 'open' : 'closed'} caption={caption} />
        </Pressable>
      ) : (
        <View
          accessible
          accessibilityLabel={copy('Checking whether your store is open')}
          className="mr-2 mt-4 min-w-24 items-center rounded-card border-2 border-dashed border-border-add-edge bg-surface px-3 pb-2 pt-4"
        >
          <Text className="font-jakarta-extrabold text-ink-secondary type-tag-word">
            · · ·
          </Text>
          <Text className="text-ink-secondary type-metadata">Checking</Text>
        </View>
      )}
    </View>
  );
}

// --- The lead as a shop sign: a scene on top, the words below ---

const SCENE = {
  owner: { tint: 'bg-tint-owner', ink: 'text-ink-owner' },
  ok: { tint: 'bg-success-surface', ink: 'text-success-foreground' },
  warn: { tint: 'bg-warning-surface', ink: 'text-booking-scheduled' },
  clay: { tint: 'bg-danger-surface', ink: 'text-danger-ink' },
} as const;
export type SceneTone = keyof typeof SCENE;

/** The headline: plain words, then the key words in the state's colour, then any words after. */
export function Headline({
  tone,
  lead,
  em,
  after = '',
}: {
  tone: SceneTone;
  lead: string;
  em: string;
  after?: string;
}) {
  return (
    <Text
      accessibilityRole="header"
      translate={false}
      className="font-jakarta-extrabold text-ink-primary type-auth-title"
    >
      {lead}
      <Text className={SCENE[tone].ink}>{em}</Text>
      {after}
    </Text>
  );
}

/** One plain fact under the headline, on the scene's tint. */
function Fact({
  tone,
  icon,
  children,
}: {
  tone: SceneTone;
  icon: typeof Package;
  children: string;
}) {
  return (
    <View
      className={`flex-row items-center gap-3 rounded-card px-3 py-2 ${SCENE[tone].tint}`}
    >
      <DecorIcon
        icon={icon}
        size={theme.icon.standard}
        color={
          tone === 'clay'
            ? color.status.danger.ink
            : theme.booking.color.scheduled
        }
      />
      <Text
        translate={false}
        className="min-w-0 flex-1 font-jakarta-semibold text-ink-primary type-caption"
      >
        {children}
      </Text>
    </View>
  );
}

/** The scene band at 1x: 144pt, the board's height. */
const SCENE_HEIGHT = theme.space[16] * 2 + theme.space[4];

export function LeadScene({
  tone,
  scene,
  children,
}: {
  tone: SceneTone;
  scene: ReactNode;
  children: ReactNode;
}) {
  // The scene's signs and medallions grow with the text, so the scene grows with them (Large text).
  const { fontScale } = useWindowDimensions();
  return (
    <View
      className="overflow-hidden rounded-panel bg-surface"
      style={{ boxShadow: theme.shadow.pinnedNote }}
    >
      <Hidden>
        <View
          className={`overflow-hidden ${SCENE[tone].tint}`}
          style={{ minHeight: SCENE_HEIGHT * Math.max(1, fontScale) }}
        >
          {scene}
        </View>
        <Valance className={SCENE[tone].tint} size={theme.space[6]} />
      </Hidden>
      <View className="gap-3 px-4 pb-4 pt-1">{children}</View>
    </View>
  );
}

export const Body = ({ children }: { children: string }) => (
  <Text translate={false} className="text-ink-primary type-body-owner">
    {children}
  </Text>
);

/** Order slips pegged on a line, one per request (up to three), and the count medallion. */
export function RequestsLead({
  count,
  onReview,
}: {
  count: number;
  onReview: () => void;
}) {
  const medal =
    (theme.space[16] + theme.space[4]) *
    Math.max(1, useWindowDimensions().fontScale);
  return (
    <LeadScene
      tone="owner"
      scene={
        <>
          <View className="pt-4">
            <Clothesline height={theme.space[16] * 2} label="">
              {Array.from({ length: Math.min(count, 3) }, (_, i) => (
                <Hung key={i} t={0.14 + i * 0.2} swing>
                  <View
                    className="h-16 w-14 gap-1 rounded-control bg-surface px-2 pt-2"
                    style={{ boxShadow: theme.shadow.hangingTag }}
                  >
                    <View className="h-5 w-5 rounded-pill border-focus border-action-owner bg-tint-owner" />
                    <View className="h-1 rounded-pill bg-border" />
                    <View className="h-1 w-3/4 rounded-pill bg-border" />
                    {/* Both edges set, so the chip has a width to sit in and never wraps "NEW". */}
                    <View
                      className="absolute -right-3 bottom-2 left-3 items-center rounded-control bg-action-owner px-1"
                      style={{ transform: [{ rotate: '-8deg' }] }}
                    >
                      <Text className="font-jakarta-extrabold text-ink-action type-metadata">
                        NEW
                      </Text>
                    </View>
                  </View>
                </Hung>
              ))}
            </Clothesline>
          </View>
          <View
            className="absolute bottom-4 right-4 items-center justify-center rounded-pill border-4 border-surface bg-action-owner"
            style={{
              width: medal,
              height: medal,
              boxShadow: theme.shadow.hangingTag,
            }}
          >
            <Text
              translate={false}
              className="text-ink-action type-tally-count"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {String(count)}
            </Text>
            <Text className="font-jakarta-bold text-ink-action type-metadata">
              WAITING
            </Text>
          </View>
        </>
      }
    >
      <Headline
        tone="owner"
        lead={
          count === 1
            ? copy('1 request is waiting for ')
            : copy('{{count}} requests are waiting for ', { count })
        }
        em={copy('your answer')}
      />
      <Body>
        {copy(
          'Each request needs a yes or no from you. Accepting holds a parcel space and a credit for every parcel in it.',
        )}
      </Body>
      <AppButton
        label="Review requests"
        actor="store-owner"
        arrow
        onPress={onReview}
      />
    </LeadScene>
  );
}

/** Banderitas over a hanging "Walang pila" board. Only drawn when every count loaded as zero. */
export function ClearLead() {
  return (
    <LeadScene
      tone="ok"
      scene={
        <>
          <Bunting compact />
          <View className="absolute inset-x-0 top-12 items-center">
            <Swing>
              <View className="items-center">
                <View
                  className="h-2 w-2 rounded-pill"
                  style={{ backgroundColor: kraft.edge }}
                />
                <View
                  className="mt-2 items-center rounded-card border-4 border-success-foreground bg-surface px-5 py-2"
                  style={{ boxShadow: theme.shadow.hangingTag }}
                >
                  <Text className="font-jakarta-extrabold text-success-foreground type-auth-title">
                    Walang pila
                  </Text>
                  <Text className="font-jakarta-bold text-ink-on-success-surface type-metadata">
                    No one waiting
                  </Text>
                </View>
              </View>
            </Swing>
          </View>
          <View className="absolute bottom-4 right-4 h-12 w-12 items-center justify-center rounded-pill border-4 border-surface bg-success-foreground">
            <Check
              size={theme.icon.standard}
              color={color.text.onAction}
              weight="bold"
            />
          </View>
        </>
      }
    >
      <Headline tone="ok" lead={copy("You're ")} em={copy('all caught up')} />
      <Body>
        {copy(
          'No requests, payments or parcels are waiting on you. New ones will show up here the moment they arrive.',
        )}
      </Body>
    </LeadScene>
  );
}

/** The shelf packed with what holds it (held boxes, then reserved), and a Puno stamp across it. */
export function FullLead({
  availability,
  ready,
  onManage,
}: {
  availability: Availability;
  ready: number;
  onManage: () => void;
}) {
  const { max, held, reserved } = capacity(availability);
  // Up to two planks of seven: held first, then reserved, in the server's proportion.
  const shown = Math.min(max, 14);
  const heldShown = max ? Math.round((held / max) * shown) : 0;
  const cells = Array.from({ length: shown }, (_, i) =>
    i < heldShown ? 'held' : reserved > 0 ? 'blank' : 'held',
  ) as ('held' | 'blank')[];
  const planks = [cells.slice(0, 7), cells.slice(7)].filter((p) => p.length);
  return (
    <LeadScene
      tone="warn"
      scene={
        <>
          <View className="gap-3 px-5 pt-4">
            {planks.map((plank, p) => (
              <View
                key={p}
                className="flex-row items-end justify-center border-b-4 px-1"
                style={{ borderColor: kraft.edge }}
              >
                {plank.map((state, i) => (
                  <ParcelBox
                    key={i}
                    n=""
                    state={state}
                    size={theme.space[10]}
                  />
                ))}
              </View>
            ))}
          </View>
          <View className="absolute inset-x-0 top-10 items-center">
            <Stamp label="Puno · Full" tone="hold" />
          </View>
        </>
      }
    >
      <Headline tone="warn" lead={copy('Your store is ')} em={copy('full')} />
      <Body>
        {copy(
          'All {{count}} spaces are held or reserved, so new requests are paused.',
          {
            count: max,
          },
        )}
      </Body>
      <Fact tone="warn" icon={Package}>
        {ready === 1
          ? copy('1 parcel is ready for pickup. Each claim frees a space.')
          : copy(
              '{{count}} parcels are ready for pickup. Each claim frees a space.',
              {
                count: ready,
              },
            )}
      </Fact>
      <AppButton
        label="Manage active parcels"
        actor="store-owner"
        arrow
        onPress={onManage}
      />
    </LeadScene>
  );
}

/** The load-card rack: only the reserved credits still hang, locked; the other hooks are bare. */
export function NoCreditsLead({
  available,
  reserved,
  onBuy,
}: {
  available: number;
  reserved: number;
  onBuy: () => void;
}) {
  const narrow = useNarrow();
  const hooks = narrow ? 4 : 6;
  const held = Math.min(reserved, hooks);
  return (
    <LeadScene
      tone="clay"
      scene={
        <>
          <View className="absolute inset-x-4 bottom-6 top-4 rounded-card bg-surface" />
          <View className="absolute left-8 top-8 flex-row gap-3">
            {Array.from({ length: hooks }, (_, i) =>
              i < held ? (
                <View
                  key={i}
                  className="h-16 w-10 items-center justify-end gap-1 rounded-control border-2 bg-accent-peach pb-1"
                  style={{ borderColor: kraft.edge }}
                >
                  <Lock size={theme.icon.small} color={color.decor.onCoin} />
                  <Text className="font-jakarta-extrabold text-decor-onCoin type-metadata">
                    HELD
                  </Text>
                </View>
              ) : (
                <View
                  key={i}
                  className="h-16 w-10 rounded-control border-2 border-dashed border-danger-foreground"
                />
              ),
            )}
          </View>
          <View
            className="absolute right-6 top-10 items-center rounded-control bg-danger-foreground px-3 py-1"
            style={{ transform: [{ rotate: '7deg' }] }}
          >
            <Text className="font-jakarta-extrabold text-ink-action type-tag-word">
              UBOS
            </Text>
            <Text className="font-jakarta-bold text-ink-action type-metadata">
              {copy('{{count}} left', { count: available })}
            </Text>
          </View>
        </>
      }
    >
      <Headline
        tone="clay"
        lead={copy("You're ")}
        em={copy('out of parcel credits')}
      />
      <Body>{copy('New requests are paused until you top up.')}</Body>
      {reserved > 0 ? (
        <Fact tone="clay" icon={Lock}>
          {reserved === 1
            ? copy(
                'Your 1 reserved credit still covers the parcels you already accepted.',
              )
            : copy(
                'Your {{count}} reserved credits still cover the parcels you already accepted.',
                { count: reserved },
              )}
        </Fact>
      ) : null}
      <AppButton
        label="Choose parcel credits"
        actor="store-owner"
        arrow
        onPress={onBuy}
      />
    </LeadScene>
  );
}

const SETUP = [
  { icon: Clock, label: 'Opening hours' },
  { icon: Package, label: 'Parcel spaces' },
  { icon: Wallet, label: 'Payment methods' },
  { icon: Coins, label: 'Service fees' },
] as const;

/** The approval framed on the wall, and the four setup areas (no done marks: setup is one flag). */
export function SetupLead({ onSetup }: { onSetup: () => void }) {
  const narrow = useNarrow();
  const item = (s: (typeof SETUP)[number]) => (
    <View
      key={s.label}
      className="min-h-target flex-1 flex-row items-center gap-2 rounded-card bg-panel-owner px-3 py-2"
    >
      <DecorIcon
        icon={s.icon}
        size={theme.icon.medium}
        color={color.status.success.foreground}
      />
      <Text className="min-w-0 shrink font-jakarta-bold text-ink-primary type-caption">
        {s.label}
      </Text>
    </View>
  );
  return (
    <LeadScene
      tone="ok"
      scene={
        <View className="absolute inset-x-0 top-6 items-center">
          <View
            className="w-44 rounded-control p-2"
            style={{ backgroundColor: kraft.edge }}
          >
            <View className="gap-1 rounded-control bg-decor-notePaper p-3">
              <Text className="font-jakarta-extrabold text-success-foreground type-metadata">
                APPROVED
              </Text>
              <View className="h-1 w-3/4 rounded-pill bg-border" />
              <View className="h-1 w-1/2 rounded-pill bg-border" />
              <View className="h-1 w-2/3 rounded-pill bg-border" />
            </View>
            <View className="absolute -bottom-3 -right-3 h-12 w-12 items-center justify-center rounded-pill border-4 border-decor-notePaper bg-success-foreground">
              <Check
                size={theme.icon.medium}
                color={color.text.onAction}
                weight="bold"
              />
            </View>
          </View>
        </View>
      }
    >
      <Headline tone="ok" lead={copy('Your store is ')} em={copy('approved')} />
      <Body>{copy('Set these four before shoppers can book you:')}</Body>
      {narrow ? (
        <View className="gap-2">{SETUP.map(item)}</View>
      ) : (
        <View className="gap-2">
          <View className="flex-row gap-2">{SETUP.slice(0, 2).map(item)}</View>
          <View className="flex-row gap-2">{SETUP.slice(2).map(item)}</View>
        </View>
      )}
      <AppButton
        label="Finish store setup"
        actor="store-owner"
        arrow
        onPress={onSetup}
      />
    </LeadScene>
  );
}

/** A pinned note: why new bookings are stopped, each in the owner's words. */
export function PausedLead({ reasons }: { reasons: string[] }) {
  return (
    <View
      className="mt-2 gap-3 rounded-panel bg-surface px-4 pb-4 pt-6"
      style={{ boxShadow: theme.shadow.pinnedNote }}
    >
      <Pushpin />
      <Text
        accessibilityRole="header"
        className="font-jakarta-extrabold text-ink-primary type-auth-title"
      >
        New bookings are paused
      </Text>
      {reasons.map((reason) => (
        <View key={reason} className="flex-row items-start gap-2">
          <DecorIcon
            icon={WarningCircle}
            size={theme.icon.medium}
            color={theme.booking.color.scheduled}
          />
          <Text
            translate={false}
            className="min-w-0 flex-1 text-ink-primary type-body-owner"
          >
            {reason}
          </Text>
        </View>
      ))}
      <View className="flex-row items-start gap-2 rounded-card bg-success-surface p-3">
        <DecorIcon
          icon={CheckCircle}
          size={theme.icon.medium}
          color={color.status.success.foreground}
        />
        <Text className="min-w-0 flex-1 text-ink-on-success-surface type-body-owner">
          You can still receive and release parcels from existing bookings.
        </Text>
      </View>
    </View>
  );
}

/** The urgent On-Demand request, pinned: its server clock, who, and the money it asks you to advance. */
export function UrgentLead({
  name,
  clock,
  count,
  deferred,
  advance,
  onReview,
}: {
  name: string;
  /** The response window left, already formatted from `response_deadline_at`. */
  clock: string;
  count: string;
  deferred: boolean;
  advance: string | null;
  onReview: () => void;
}) {
  return (
    <View
      className="mt-2 gap-3 rounded-panel bg-surface px-4 pb-4 pt-6"
      style={{
        boxShadow: theme.shadow.pinnedNote,
        transform: [{ rotate: '-0.5deg' }],
      }}
    >
      <Pushpin tone="rust" />
      <View
        accessible
        accessibilityRole="timer"
        accessibilityLabel={copy('{{time}} to respond', { time: clock })}
        className="flex-row items-center gap-3"
      >
        <View className="h-14 w-14 items-center justify-center rounded-pill bg-warning-surface">
          <DecorIcon
            icon={Clock}
            size={theme.icon.large}
            color={theme.booking.color.scheduled}
          />
        </View>
        <View>
          <Text
            translate={false}
            className="text-ink-primary type-tally-count"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {clock}
          </Text>
          <Text className="text-ink-secondary type-caption">to respond</Text>
        </View>
      </View>
      <Body>
        {copy(
          "{{name}}'s On-Demand request closes when this response window ends.",
          {
            name,
          },
        )}
      </Body>
      <View className="flex-row flex-wrap items-center gap-3 border-t border-border-danger-divider pt-3">
        <BottleCap type="on_demand" label={false} />
        <View className="min-w-0 flex-1">
          <Text
            translate={false}
            className="font-jakarta-extrabold text-ink-primary type-card-title"
          >
            {name}
          </Text>
          <Text translate={false} className="text-ink-secondary type-caption">
            {deferred
              ? copy('{{count}} · Deferred COD requested', { count })
              : count}
          </Text>
        </View>
        {advance ? (
          <AmountTag amount={advance} label={copy('to advance')} />
        ) : null}
      </View>
      <AppButton
        label="Review urgent request"
        actor="store-owner"
        arrow
        onPress={onReview}
      />
    </View>
  );
}

// --- Today at your counter: three bins on a ledge, sachet strips overhead ---

const SACHETS = [
  color.action.owner,
  color.accent.amber,
  color.action.shopper,
  color.accent.peach,
  color.action.owner,
  color.accent.amber,
  color.action.shopper,
  color.accent.peach,
];

function Sachets() {
  return (
    <Hidden className="absolute inset-x-5 top-1 flex-row justify-between">
      {SACHETS.map((fill, i) => (
        <Swing key={i}>
          <View className="items-center">
            <View
              className="h-1 w-4 rounded-control"
              style={{ backgroundColor: kraft.edge }}
            />
            {Array.from({ length: i % 2 ? 2 : 3 }, (_, j) => (
              <View
                key={j}
                className="h-2 w-3 rounded-control"
                style={{
                  backgroundColor: fill,
                  marginTop: theme.border.hairline,
                }}
              />
            ))}
          </View>
        </Swing>
      ))}
    </Hidden>
  );
}

function Bin({
  count,
  noun,
  qualifier,
  name,
  art,
  stacked,
  onPress,
}: {
  count?: number;
  noun: string;
  qualifier: string;
  /** The whole label read aloud: "payments to verify". */
  name: string;
  art: (n: number) => ReactNode;
  stacked: boolean;
  onPress: () => void;
}) {
  const known = count !== undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        known
          ? `${count} ${copy(name)}`
          : copy('{{label}}, not loaded', { label: copy(name) })
      }
      onPress={onPress}
      className={`${stacked ? 'flex-row items-end gap-3' : 'flex-1'} active:opacity-80`}
    >
      <Hidden
        className={`${stacked ? 'w-24' : ''} h-14 flex-row items-end justify-center`}
      >
        {known && count > 0 ? art(count) : null}
      </Hidden>
      <View
        className={`${stacked ? 'flex-1' : ''} items-center rounded-card bg-surface px-1 pb-2 pt-3`}
        style={{ boxShadow: theme.shadow.hangingTag }}
      >
        <View
          className="absolute -top-1 left-0 right-0 h-2 rounded-control"
          style={{ backgroundColor: kraft.edge }}
        />
        <Text
          translate={false}
          className={`type-tally-count ${known && count > 0 ? 'text-ink-owner' : 'text-ink-secondary'}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {known ? String(count) : '–'}
        </Text>
        <Text className="text-center font-jakarta-extrabold text-ink-primary type-caption">
          {noun}
        </Text>
        <Text className="text-center text-ink-secondary type-metadata">
          {qualifier}
        </Text>
      </View>
    </Pressable>
  );
}

const Slips = (n: number) =>
  Array.from({ length: Math.min(n, 3) }, (_, i) => (
    <View
      key={i}
      className="-mx-2 h-10 w-8 gap-1 rounded-control bg-surface p-1"
      style={{
        boxShadow: theme.shadow.hangingTag,
        transform: [{ rotate: ['-8deg', '5deg', '-2deg'][i] ?? '0deg' }],
      }}
    >
      <View className="h-3 w-3 rounded-control bg-booking-mint" />
      <View className="h-1 rounded-pill bg-border" />
      <View className="h-1 rounded-pill bg-border" />
    </View>
  ));

const Road = (n: number) => (
  <View className="flex-row items-end">
    {Array.from({ length: Math.min(n, 2) }, (_, i) => (
      <ParcelBox key={i} n="" state="blank" size={theme.space[8]} />
    ))}
    <View className="mb-1 ml-1">
      <Truck size={theme.icon.medium} color={theme.booking.color.scheduled} />
    </View>
  </View>
);

const Stack = (n: number) => (
  <View className="items-center">
    {n > 2 ? <ParcelBox n="" state="held" size={theme.space[8]} /> : null}
    <View className="-mt-2 flex-row">
      {Array.from({ length: Math.min(n, 2) }, (_, i) => (
        <ParcelBox key={i} n="" state="held" size={theme.space[8]} />
      ))}
    </View>
  </View>
);

export function CounterBins({
  payments,
  arriving,
  ready,
  stacked,
  onPayments,
  onParcels,
}: {
  payments?: number;
  arriving?: number;
  ready?: number;
  /** One bin a row, when three no longer fit (talliesPerRow). */
  stacked: boolean;
  onPayments: () => void;
  onParcels: () => void;
}) {
  const narrow = useNarrow();
  return (
    <View className="gap-2">
      <View className="min-h-target flex-row items-center justify-between gap-2">
        <Text
          accessibilityRole="header"
          className="min-w-0 shrink font-jakarta-extrabold text-section-title text-ink-primary"
        >
          Today at your counter
        </Text>
        {narrow ? null : (
          <View className="flex-row items-center gap-1">
            <DecorIcon
              icon={ArrowClockwise}
              size={theme.icon.small}
              color={owner}
            />
            <Text className="font-jakarta-semibold text-ink-secondary type-metadata">
              Updates by itself
            </Text>
          </View>
        )}
      </View>
      <View
        className="overflow-hidden rounded-panel bg-decor-corkboard-surface px-3 pt-10"
        style={{
          borderWidth: theme.space[1],
          borderColor: color.decor.corkboard.frame,
        }}
      >
        <Sachets />
        <View className={stacked ? 'gap-3' : 'flex-row items-end gap-2'}>
          <Bin
            count={payments}
            noun={copy('Payments')}
            qualifier={copy('to verify')}
            name="payments to verify"
            art={Slips}
            stacked={stacked}
            onPress={onPayments}
          />
          <Bin
            count={arriving}
            noun={copy('Parcels')}
            qualifier={copy('arriving')}
            name="parcels arriving"
            art={Road}
            stacked={stacked}
            onPress={onParcels}
          />
          <Bin
            count={ready}
            noun={copy('Ready')}
            qualifier={copy('for pickup')}
            name="ready for pickup"
            art={Stack}
            stacked={stacked}
            onPress={onParcels}
          />
        </View>
        <Hidden>
          <View
            className="-mx-3 mt-3 h-3"
            style={{ backgroundColor: kraft.edge }}
          />
        </Hidden>
      </View>
    </View>
  );
}

// --- Your shelf: the space on top, the shoppers whose boxes are on it underneath ---

export type AtStoreRow = {
  id: number;
  name: string;
  type: string;
  count: number;
};

/** Above this many spaces the rack would be crumbs: it is drawn as 30 cells in proportion. */
const MAX_CELLS = 30;

function Rack({
  max,
  held,
  reserved,
}: {
  max: number;
  held: number;
  reserved: number;
}) {
  const scale = max > MAX_CELLS ? MAX_CELLS / max : 1;
  const total = Math.round(max * scale);
  const h = Math.round(held * scale);
  const r = Math.min(Math.round(reserved * scale), total - h);
  // Eight 32pt boxes a plank still fit the 294pt card at 360pt.
  const rows = Math.max(Math.ceil(total / 8), 1);
  const cols = Math.ceil(total / rows);
  const cells = Array.from({ length: total }, (_, i) =>
    i < h ? 'held' : i < h + r ? 'reserved' : 'free',
  );
  return (
    <Hidden className="gap-3">
      {Array.from({ length: rows }, (_, row) => (
        <View
          key={row}
          className="border-b-4"
          style={{ borderColor: kraft.edge }}
        >
          <View className="flex-row items-end justify-between">
            {cells
              .slice(row * cols, row * cols + cols)
              .map((cell, i) =>
                cell === 'free' ? (
                  <View
                    key={i}
                    className="mb-1 h-1 w-6 rounded-pill bg-border-progress-idle"
                  />
                ) : (
                  <ParcelBox
                    key={i}
                    n=""
                    state={cell === 'held' ? 'held' : 'blank'}
                    size={theme.space[8]}
                  />
                ),
              )}
          </View>
        </View>
      ))}
    </Hidden>
  );
}

function Legend({
  held,
  reserved,
  free,
}: {
  held: number;
  reserved: number;
  free: number;
}) {
  const item = (swatch: ReactNode, n: number, word: string) => (
    <View className="flex-row items-center gap-1">
      <Hidden>{swatch}</Hidden>
      <Text translate={false} className="text-ink-secondary type-caption">
        <Text className="font-jakarta-extrabold text-ink-primary">
          {String(n)}
        </Text>{' '}
        {word}
      </Text>
    </View>
  );
  return (
    <View className="flex-row flex-wrap gap-x-4 gap-y-1">
      {item(
        <View
          className="h-3 w-3 rounded-control"
          style={{
            backgroundColor: kraft.top,
            borderWidth: 1,
            borderColor: color.action.owner,
          }}
        />,
        held,
        copy('held'),
      )}
      {item(
        <View className="h-3 w-3 rounded-control border border-dashed border-border-add-edge" />,
        reserved,
        copy('reserved'),
      )}
      {item(
        <View className="h-1 w-3 rounded-pill bg-border-progress-idle" />,
        free,
        copy('free'),
      )}
    </View>
  );
}

export function ShelfCard({
  availability,
  rows,
  failed,
  onOpen,
  onRow,
}: {
  availability: Availability;
  rows?: AtStoreRow[];
  failed: boolean;
  onOpen: () => void;
  onRow: (id: number) => void;
}) {
  const { max, held, reserved, free } = capacity(availability);
  return (
    <View className="gap-2">
      <GroupHead title={copy('Your shelf')} />
      <View className="overflow-hidden rounded-panel border border-border bg-surface">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy(
            'Your parcel space: {{free}} free of {{max}}. {{held}} held, {{reserved}} reserved. Opens Parcels.',
            { free, max, held, reserved },
          )}
          onPress={onOpen}
          className="gap-3 p-4 active:bg-pressed-row"
        >
          <View className="flex-row items-center gap-3">
            <Text
              translate={false}
              className={`type-credit-count ${free ? 'text-ink-owner' : 'text-ink-secondary'}`}
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {String(free)}
            </Text>
            <View className="min-w-0 flex-1">
              <Text
                translate={false}
                className="font-jakarta-extrabold text-ink-primary type-card-title"
              >
                {free === 1 ? copy('space free') : copy('spaces free')}
              </Text>
              <Text
                translate={false}
                className="text-ink-secondary type-caption"
              >
                {copy('of {{max}} in your store', { max })}
              </Text>
            </View>
            <DecorIcon
              icon={CaretRight}
              size={theme.icon.medium}
              color={color.text.secondary}
            />
          </View>
          {max > 0 ? <Rack max={max} held={held} reserved={reserved} /> : null}
          <Legend held={held} reserved={reserved} free={free} />
        </Pressable>
        <TicketTear />
        <View className="flex-row items-center justify-between gap-2 px-4 pt-1">
          <View className="min-w-0 shrink flex-row items-center gap-2">
            <DecorIcon
              icon={Package}
              size={theme.icon.medium}
              color={color.status.success.foreground}
            />
            <Text
              accessibilityRole="header"
              className="min-w-0 shrink font-jakarta-extrabold text-ink-primary type-card-title"
            >
              Waiting for pickup
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy('View all parcels at your store')}
            onPress={onOpen}
            className="min-h-target flex-row items-center gap-1 px-1"
          >
            <Text className="font-jakarta-bold text-caption text-ink-owner">
              View all
            </Text>
            <DecorIcon
              icon={ArrowRight}
              size={theme.icon.small}
              color={owner}
            />
          </Pressable>
        </View>
        {!rows ? (
          <Text className="px-4 pb-4 text-ink-secondary type-caption">
            {failed
              ? 'Parcels waiting for pickup could not load.'
              : 'Loading parcels waiting for pickup.'}
          </Text>
        ) : rows.length === 0 ? (
          <View className="flex-row items-center gap-2 px-4 pb-4">
            <DecorIcon
              icon={Check}
              size={theme.icon.medium}
              color={color.text.secondary}
            />
            <Text className="min-w-0 flex-1 text-ink-secondary type-body-owner">
              No parcels are waiting for pickup.
            </Text>
          </View>
        ) : (
          rows.slice(0, 3).map((row, i) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              accessibilityLabel={copy('{{name}}, {{count}} ready for pickup', {
                name: row.name,
                count:
                  row.count === 1
                    ? copy('1 parcel')
                    : copy('{{count}} parcels', { count: row.count }),
              })}
              onPress={() => onRow(row.id)}
              className={`min-h-16 flex-row items-center gap-3 py-2 pl-4 pr-3 active:bg-pressed-row ${i > 0 ? 'border-t border-border' : ''}`}
            >
              {isBookingType(row.type) ? (
                <Hidden>
                  <BottleCap type={row.type} label={false} />
                </Hidden>
              ) : null}
              <View className="min-w-0 flex-1">
                <Text
                  translate={false}
                  className="font-jakarta-extrabold text-ink-primary type-card-title"
                >
                  {row.name}
                </Text>
                <Text
                  translate={false}
                  className="font-jakarta-semibold text-success-foreground type-caption"
                >
                  {row.count === 1
                    ? copy('1 parcel ready')
                    : copy('{{count}} parcels ready', { count: row.count })}
                </Text>
              </View>
              <Hidden className="flex-row items-center">
                {Array.from({ length: Math.min(row.count, 3) }, (_, b) => (
                  <View key={b} style={{ marginLeft: b ? -theme.space[3] : 0 }}>
                    <ParcelBox n="" state="held" size={theme.space[8]} />
                  </View>
                ))}
                {row.count > 3 ? (
                  <Text className="ml-1 font-jakarta-extrabold text-ink-secondary type-metadata">
                    {`+${row.count - 3}`}
                  </Text>
                ) : null}
              </Hidden>
              <DecorIcon
                icon={CaretRight}
                size={theme.icon.medium}
                color={color.text.secondary}
              />
            </Pressable>
          ))
        )}
      </View>
    </View>
  );
}

// --- Store health: two matching perforated tickets ---

function Ticket({
  tone,
  icon,
  label,
  value,
  sub,
  foot,
  link,
  name,
  onPress,
}: {
  tone: 'earn' | 'credit';
  icon: typeof Coins;
  label: string;
  value: string;
  sub: string;
  foot: string;
  link: string;
  name: string;
  onPress: () => void;
}) {
  const earn = tone === 'earn';
  const ink = earn ? color.status.success.foreground : owner;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={onPress}
      className={`flex-1 overflow-hidden rounded-panel active:opacity-80 ${earn ? 'bg-success-surface' : 'bg-tint-owner'}`}
    >
      <View className="gap-1 px-3 pb-3 pt-4">
        <View className="flex-row items-center gap-2">
          <DecorIcon icon={icon} size={theme.icon.small} color={ink} />
          <Text className="font-jakarta-bold text-ink-primary type-caption">
            {label}
          </Text>
        </View>
        <Text
          translate={false}
          className={`font-jakarta-extrabold type-auth-title ${earn ? 'text-success-foreground' : 'text-ink-owner'}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {value}
        </Text>
        <Text
          translate={false}
          className={`font-jakarta-semibold type-caption ${earn ? 'text-ink-on-success-surface' : 'text-ink-on-owner-tint'}`}
        >
          {sub}
        </Text>
      </View>
      <TicketTear />
      <View className="mt-auto gap-1 px-3 pb-4 pt-2">
        <Text
          translate={false}
          className={`type-caption ${earn ? 'text-ink-on-success-surface' : 'text-ink-on-owner-tint'}`}
        >
          {foot}
        </Text>
        <View className="flex-row items-center gap-1">
          <Text
            className={`font-jakarta-bold underline type-caption ${earn ? 'text-success-foreground' : 'text-ink-owner'}`}
          >
            {link}
          </Text>
          <DecorIcon icon={ArrowRight} size={theme.icon.small} color={ink} />
        </View>
      </View>
    </Pressable>
  );
}

export function HealthTickets({
  earnings,
  earningsFailed,
  available,
  reserved,
  onEarnings,
  onCredits,
}: {
  earnings?: { total: string; parcels: number };
  earningsFailed: boolean;
  available: number;
  reserved: number;
  onEarnings: () => void;
  onCredits: () => void;
}) {
  const stacked =
    useWindowDimensions().fontScale >= theme.layout.largeFontScale;
  const parcels = earnings
    ? earnings.parcels === 1
      ? copy('1 completed parcel')
      : copy('{{count}} completed parcels', { count: earnings.parcels })
    : earningsFailed
      ? copy('Could not load')
      : copy('Loading');
  const reservedLine =
    reserved === 1
      ? copy('1 reserved for accepted parcels')
      : copy('{{count}} reserved for accepted parcels', { count: reserved });
  return (
    <View className="gap-2">
      <GroupHead title={copy('Store health')} />
      <View className={stacked ? 'gap-3' : 'flex-row gap-3'}>
        <Ticket
          tone="earn"
          icon={Coins}
          label={copy('This week')}
          value={earnings ? earnings.total : '–'}
          sub={earnings ? copy('earned in fees') : parcels}
          foot={earnings ? parcels : copy('Pull down to retry')}
          link={copy('Earnings')}
          name={
            earnings
              ? copy(
                  "This week's earnings, {{total}}, {{parcels}}. Opens Earnings",
                  {
                    total: earnings.total,
                    parcels,
                  },
                )
              : copy("This week's earnings, {{state}}. Opens Earnings", {
                  state: parcels,
                })
          }
          onPress={onEarnings}
        />
        <Ticket
          tone="credit"
          icon={Tag}
          label={copy('Parcel credits')}
          value={String(available)}
          sub={copy('available')}
          foot={reservedLine}
          link={copy('Credits')}
          name={copy(
            '{{count}} parcel credits available, {{reserved}}. Opens Credits',
            {
              count: available,
              reserved: reservedLine,
            },
          )}
          onPress={onCredits}
        />
      </View>
    </View>
  );
}
