import { useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { ArrowLeft, Clock, LockSimple, Receipt } from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { SignFoot, StringLine } from '@/components/ui/storefront';
import { Valance } from '@/components/ui/valance';
import { Swing, useBleed } from '@/features/auth/components/auth-sign';
import { Stamp } from '@/features/booking/booking-line';
import { wholePeso } from '@/features/booking/booking-setup';
import { peso } from '@/features/booking/draft';
import { methodName } from '@/features/booking/wallets';
import { shortDate } from '@/features/review/review-ui';
import { Bunting } from '@/features/welcome/duo-awning';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import type { CreditPlan, CreditPurchase } from '../my-store-api';
import { Brand } from '../owner-chrome';

/**
 * The parcel-credit pieces of the owner's storefront: packs are prepaid load cards hung on a kraft
 * peg rail, and a top-up's card stays on its hook until the server says it is settled. Every
 * figure comes from the API or is plain arithmetic on it; nothing here decides a status.
 */

/** Card colour and gloss by plan `code`. Admins create plans freely, so any other code is kraft. */
const ART = {
  sakto: {
    card: 'bg-accent-peach',
    ink: 'text-decor-onCoin',
    ring: theme.color.decor.onCoin,
    gloss: 'Just right for now',
  },
  suki: {
    card: 'bg-action-shopper',
    ink: 'text-ink-action',
    ring: theme.color.text.onAction,
    gloss: 'For your regulars',
  },
  bossing: {
    card: 'bg-action-owner',
    ink: 'text-ink-action',
    ring: theme.color.text.onAction,
    gloss: 'Stock up like the boss',
  },
} as const;
const KRAFT = {
  card: 'bg-decor-kraft-top',
  ink: 'text-ink-on-owner-tint',
  ring: theme.color.text.onOwnerTint,
  gloss: null,
};
export const planArt = (code: string | null | undefined) =>
  ART[(code ?? '').toLowerCase() as keyof typeof ART] ?? KRAFT;

/** A pack as a card draws it, from a plan or from a top-up's snapshot of one. */
export type Pack = {
  code: string;
  name: string;
  credits: number;
  price: string;
};
export const packOf = (plan: CreditPlan): Pack => ({
  code: plan.code,
  name: plan.name,
  credits: plan.parcel_credits,
  price: plan.price,
});
export const packOfPurchase = (purchase: CreditPurchase): Pack => ({
  code: purchase.plan_code,
  name: purchase.plan_name,
  credits: purchase.parcel_credits,
  price: purchase.amount,
});

/** Price per credit, kept to the centavo. */
export const perCredit = (pack: Pack) =>
  Math.round((Number(pack.price) / Math.max(pack.credits, 1)) * 100) / 100;
/** "₱8", or "₱6.80" when it has centavos. */
export const shortPeso = (amount: number) =>
  Number.isInteger(amount) ? wholePeso(amount) : peso(amount);

const CARD = {
  rack: {
    pad: 'px-2 pb-3 pt-6',
    name: 'text-body-owner',
    num: 'text-tally-count',
    unit: 'type-metadata',
    strip: 'type-metadata',
    price: 'text-section-title',
  },
  mid: {
    pad: 'px-3 pb-3 pt-6',
    name: 'text-body-owner',
    num: 'text-credit-count',
    unit: 'type-metadata',
    strip: 'type-metadata',
    price: 'text-section-title',
  },
  big: {
    pad: 'px-4 pb-4 pt-8',
    name: 'text-section-title',
    num: 'text-credit-count',
    unit: 'type-caption',
    strip: 'type-caption',
    price: 'text-display',
  },
} as const;

/** Card widths, built from the spacing scale: 208 for a pack page, 168 for a top-up. */
const WIDTH = {
  big: theme.space[16] * 3 + theme.space[4],
  mid: theme.space[16] * 2 + theme.space[10],
};

/** One prepaid load card. Decorative: whatever holds it carries the name a screen reader reads. */
export function LoadCard({
  pack,
  size = 'rack',
}: {
  pack: Pack;
  size?: keyof typeof CARD;
}) {
  const art = planArt(pack.code);
  const type = CARD[size];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="rounded-card"
      style={{
        boxShadow: theme.shadow.hangingTag,
        width: size === 'rack' ? '100%' : WIDTH[size],
      }}
    >
      <View className={`overflow-hidden rounded-card ${art.card} ${type.pad}`}>
        <View
          className="absolute -bottom-8 -right-6 rounded-pill opacity-10"
          style={{
            width: theme.space[16] + theme.space[8],
            height: theme.space[16] + theme.space[8],
            borderWidth: theme.space[3],
            borderColor: art.ring,
          }}
        />
        <View className="absolute left-1/2 top-2 -ml-3 h-2 w-6 rounded-control bg-canvas" />
        <Text
          translate={false}
          className={`font-jakarta-extrabold ${type.name} ${art.ink}`}
        >
          {pack.name}
        </Text>
        <Text
          className={`mt-1 font-jakarta-extrabold ${type.num} ${art.ink}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {String(pack.credits)}
        </Text>
        <Text className={`font-jakarta-bold ${type.unit} ${art.ink}`}>
          parcel credits
        </Text>
        <Text
          translate={false}
          className={`mt-2 rounded-control bg-disabled-surface px-1 py-1 text-center font-jakarta-extrabold text-ink-primary ${type.strip}`}
        >
          {copy('{{amount}} each', { amount: shortPeso(perCredit(pack)) })}
        </Text>
        <Text
          translate={false}
          className={`mt-1 font-jakarta-extrabold ${type.price} ${art.ink}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {wholePeso(pack.price)}
        </Text>
      </View>
    </View>
  );
}

/** The kraft rail cards hang from. */
export function Rail({ short = false }: { short?: boolean }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`h-3 rounded-control border-b-2 border-decor-kraft-edge bg-decor-kraft-top ${short ? 'w-2/3 self-center' : ''}`}
    />
  );
}

function Hook() {
  return (
    <View
      className="h-4 rounded-control bg-ink-secondary"
      style={{ width: theme.border.focus }}
    />
  );
}

const TILT = ['-2deg', '1.5deg', '-1deg'];

/**
 * The rack: every plan on sale, three to a rail, all the same size so no pack is featured. Under
 * each card, the plan's gloss and how much less each credit costs than on the dearest card.
 */
export function Rack({
  plans,
  onOpen,
}: {
  plans: CreditPlan[];
  onOpen: (plan: CreditPlan) => void;
}) {
  const rows: CreditPlan[][] = [];
  for (let i = 0; i < plans.length; i += 3) rows.push(plans.slice(i, i + 3));
  return (
    <View className="gap-6">
      {rows.map((row, r) => (
        <View key={r}>
          <Rail />
          <View className="flex-row gap-2">
            {[0, 1, 2].map((c) => {
              const plan = row[c];
              if (!plan) return <View key={c} className="min-w-0 flex-1" />;
              const pack = packOf(plan);
              const art = planArt(plan.code);
              return (
                <View key={plan.id} className="min-w-0 flex-1 items-center">
                  <Hook />
                  <Swing>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={copy(
                        '{{name}}, {{count}} parcel credits for {{price}}',
                        {
                          name: plan.name,
                          count: plan.parcel_credits,
                          price: peso(plan.price),
                        },
                      )}
                      accessibilityHint={copy('Opens this card')}
                      onPress={() => onOpen(plan)}
                      testID={`plan-${plan.id}`}
                      className="w-full active:opacity-80"
                      style={{ transform: [{ rotate: TILT[c] ?? '0deg' }] }}
                    >
                      <LoadCard pack={pack} />
                    </Pressable>
                  </Swing>
                  {art.gloss ? (
                    <Text className="mt-3 text-center text-ink-secondary type-metadata">
                      {art.gloss}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

/** The rack's shape while packs load: the same rail, hooks and tilt, with blank cards. */
export function RackSkeleton() {
  return (
    <View
      accessible
      accessibilityLabel={copy('Loading credit packs')}
      accessibilityState={{ busy: true }}
    >
      <View className="h-12" />
      <Rail />
      <View className="flex-row gap-2">
        {TILT.map((tilt, c) => (
          <View key={c} className="min-w-0 flex-1 items-center">
            <Hook />
            <View
              className="w-full rounded-card bg-booking-muted"
              style={{
                height: theme.space[16] * 2 + theme.space[8],
                transform: [{ rotate: tilt }],
              }}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Parcel credits before the counts arrive: the awning, the rack and the two link rows. */
export function CreditsSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <>
      <CreditSign
        title={copy('Parcel credits')}
        sub={copy('Checking your credits…')}
        onBack={onBack}
      />
      <RackSkeleton />
      <View className="gap-3 rounded-panel border border-border bg-surface p-4">
        {[0, 1].map((i) => (
          <View key={i} className="flex-row items-center gap-3">
            <View className="h-10 w-10 rounded-pill bg-booking-muted" />
            <View className="min-w-0 flex-1 gap-2">
              <View className="h-4 w-1/2 rounded-control bg-booking-muted" />
              <View className="h-3 w-3/4 rounded-control bg-booking-muted" />
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

export type DoorTone = 'ok' | 'low' | 'zero' | 'dashed';
const DOOR: Record<DoorTone, { box: string; ink: string; sub: string }> = {
  ok: {
    box: 'border-action-owner bg-canvas',
    ink: 'text-ink-owner',
    sub: 'text-ink-secondary',
  },
  low: {
    box: 'border-booking-scheduled bg-warning-surface',
    ink: 'text-booking-scheduled',
    sub: 'text-ink-primary',
  },
  zero: {
    box: 'border-danger-foreground bg-danger-surface',
    ink: 'text-danger-foreground',
    sub: 'text-ink-primary',
  },
  /** Nothing to show yet: the earnings door before the first coin. */
  dashed: {
    box: 'border-dashed border-border-add-edge bg-surface',
    ink: 'text-ink-primary',
    sub: 'text-ink-secondary',
  },
};

/** A door sign hung under an awning: a short figure, and what it means under it. */
export function HangingDoor({
  big,
  small,
  label,
  tone,
}: {
  big: string;
  small: string;
  /** What a screen reader says, when the two lines alone read oddly. */
  label?: string;
  tone: DoorTone;
}) {
  const door = DOOR[tone];
  return (
    <View className="items-center">
      <StringLine />
      <Swing>
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={label ?? `${big}, ${small}`}
          className={`items-center rounded-card border-2 px-3 pb-2 pt-4 ${door.box}`}
          style={{
            boxShadow: theme.shadow.hangingTag,
            minWidth: theme.space[12] * 2,
          }}
        >
          <View className="absolute top-1 h-2 w-2 rounded-pill bg-decor-string" />
          <Text
            translate={false}
            className={`type-tag-word ${door.ink}`}
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {big}
          </Text>
          <Text className={`text-center type-metadata ${door.sub}`}>
            {small}
          </Text>
        </View>
      </Swing>
    </View>
  );
}

/**
 * The owner-orange awning at the very top of a page, as on My store: the page paints the status
 * bar orange (`AppScreen` `inset`) and Back sits on the awning itself, never on a cream bar above.
 */
export function CreditSign({
  title,
  sub,
  facts,
  door,
  under,
  onBack,
}: {
  title: string;
  sub: string;
  facts?: string;
  door?: ReactNode;
  /** Hung under the valance on the left, beside the door (the earnings banderitas). */
  under?: ReactNode;
  onBack?: () => void;
}) {
  const bleed = useBleed();
  return (
    <View className={bleed}>
      <View className="gap-1 bg-action-owner px-4 pb-4 pt-1">
        {onBack ? (
          <View className="min-h-prominent flex-row items-center pb-1">
            <BackDisc onBack={onBack} />
          </View>
        ) : null}
        <Text
          accessibilityRole="header"
          className="font-jakarta-extrabold text-display text-ink-action"
        >
          {title}
        </Text>
        <Text className="font-jakarta-semibold text-body-owner text-ink-action">
          {sub}
        </Text>
        {facts ? (
          <Text className="mt-1 text-ink-action type-caption">{facts}</Text>
        ) : null}
      </View>
      <SignFoot actor="store-owner" door={door}>
        {under}
      </SignFoot>
    </View>
  );
}

/** Back, and on the pages after the rack, the AbotSari mark beside it. */
export function BackBar({
  onBack,
  brand = false,
}: {
  onBack: () => void;
  brand?: boolean;
}) {
  return (
    <View className="min-h-prominent flex-row items-center gap-3 pb-2">
      <BackDisc onBack={onBack} />
      {brand ? <Brand /> : null}
    </View>
  );
}

function BackDisc({ onBack }: { onBack: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy('Back')}
      onPress={onBack}
      testID="credits-back"
      className="h-target w-target items-center justify-center rounded-pill bg-surface active:opacity-80"
      style={{ boxShadow: theme.shadow.hangingTag }}
    >
      <ArrowLeft size={theme.icon.standard} color={theme.color.text.primary} />
    </Pressable>
  );
}

/** "Suki #18 is waiting for payment", with Continue. Continue always reads the top-up first. */
export function WaitTag({
  purchase,
  onContinue,
  flat = false,
}: {
  purchase: CreditPurchase;
  onContinue: () => void;
  flat?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const stack = fontScale >= theme.layout.largeFontScale;
  return (
    <View
      testID="wait-tag"
      className={`gap-3 rounded-card border border-border-sand-edge bg-surface pl-8 pr-3 ${flat ? 'py-2' : 'py-3'} ${stack ? '' : 'flex-row items-center'}`}
      style={
        flat
          ? undefined
          : {
              boxShadow: theme.shadow.hangingTag,
              transform: [{ rotate: '-1deg' }],
            }
      }
    >
      <View className="absolute left-3 top-1/2 -mt-1 h-2 w-2 rounded-pill border border-border-sand-edge bg-canvas" />
      <View className="min-w-0 flex-1 flex-row items-start gap-2">
        <Clock size={theme.icon.medium} color={theme.booking.color.scheduled} />
        <View className="min-w-0 flex-1">
          <Text
            translate={false}
            className="font-jakarta-bold text-caption text-ink-primary"
          >
            {copy('{{plan}} #{{id}} is waiting for payment', {
              plan: purchase.plan_name,
              id: purchase.id,
            })}
          </Text>
          <Text translate={false} className="text-ink-secondary type-metadata">
            {copy('Started {{date}}, {{amount}}', {
              date: shortDate(purchase.submitted_at),
              amount: peso(purchase.amount),
            })}
          </Text>
        </View>
      </View>
      <AppButton
        label="Continue"
        accessibilityLabel={copy('Continue top-up #{{id}}', {
          id: purchase.id,
        })}
        actor="store-owner"
        variant="secondary"
        size="compact"
        onPress={onContinue}
        testID="wait-continue"
      />
    </View>
  );
}

/**
 * A top-up's card: on its short rail and hook while the purchase is open, or taken down once the
 * server has settled it. The stamp names the state in words. Nothing here moves on a money result.
 */
export function HookedCard({
  pack,
  stamp,
  hooked = true,
}: {
  pack: Pack;
  stamp: { label: string; tone: 'hold' | 'ok' | 'bad' | 'off' };
  hooked?: boolean;
}) {
  return (
    <View className="items-center pb-8">
      {hooked ? (
        <View className="w-full items-center pt-8">
          <Bunting compact still />
          <Rail short />
          <Hook />
        </View>
      ) : null}
      <View style={{ transform: [{ rotate: '-2deg' }] }}>
        <LoadCard pack={pack} size="mid" />
      </View>
      <View className="absolute bottom-2 right-6">
        <Stamp label={stamp.label} tone={stamp.tone} still />
      </View>
    </View>
  );
}

/** A dotted-leader row of a slip or a fact list. */
export function SlipRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View
      className={`flex-row flex-wrap justify-between gap-x-3 gap-y-1 py-2 ${strong ? '' : 'border-b border-dotted border-border-progress-idle'}`}
    >
      <Text
        translate={false}
        className={`min-w-0 shrink type-body-owner ${strong ? 'font-jakarta-bold text-ink-primary' : 'text-ink-secondary'}`}
      >
        {label}
      </Text>
      <Text
        translate={false}
        className={`text-ink-primary ${strong ? 'font-jakarta-extrabold text-section-title' : 'font-jakarta-bold text-body-owner'}`}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {value}
      </Text>
    </View>
  );
}

/** Plain facts about a top-up or a card, on a white panel. */
export function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <View className="rounded-panel border border-border bg-surface px-4 py-1">
      {rows.map(([label, value], i) => (
        <View
          key={label}
          className={`flex-row flex-wrap justify-between gap-x-3 gap-y-1 py-3 ${i ? 'border-t border-border' : ''}`}
        >
          <Text
            translate={false}
            className="min-w-0 shrink text-ink-secondary type-body-owner"
          >
            {label}
          </Text>
          <Text
            translate={false}
            className="font-jakarta-bold text-body-owner text-ink-primary"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** "Paid by GCash" from the server's payment record; plain "Paid" when it has none. */
export const paidBy = (purchase: CreditPurchase) =>
  purchase.payment?.payment_method
    ? copy('Paid by {{wallet}}', {
        wallet: methodName(purchase.payment.payment_method),
      })
    : copy('Paid');

/** The top-up slip: a resibo of what was paid, torn off under the card on Success. */
export function TopUpSlip({ purchase }: { purchase: CreditPurchase }) {
  return (
    <View testID="topup-slip">
      <View
        className="gap-1 rounded-t-control bg-surface px-4 pt-4"
        style={{ boxShadow: theme.shadow.pinnedNote }}
      >
        <View className="flex-row items-center gap-3 border-b-2 border-dashed border-border-progress-idle pb-3">
          <View className="h-10 w-10 items-center justify-center rounded-pill bg-tint-owner">
            <Receipt
              size={theme.icon.medium}
              color={theme.color.text.ownerAccent}
            />
          </View>
          <View className="min-w-0 flex-1">
            <Text
              accessibilityRole="header"
              className="text-ink-primary type-card-title"
            >
              Top-up slip
            </Text>
            <Text
              translate={false}
              className="text-ink-secondary type-metadata"
            >
              {copy('Purchase #{{id}}', { id: purchase.id })}
            </Text>
          </View>
        </View>
        <SlipRow
          label={copy('{{plan}}, {{count}} parcel credits', {
            plan: purchase.plan_name,
            count: purchase.parcel_credits,
          })}
          value={peso(purchase.amount)}
        />
        <SlipRow
          label={paidBy(purchase)}
          value={shortDate(purchase.confirmed_at)}
        />
        <View className="mt-2 border-t-2 border-dashed border-border-progress-idle pb-2">
          <SlipRow
            strong
            label={copy('Total paid')}
            value={peso(purchase.amount)}
          />
        </View>
      </View>
      <Valance className="bg-surface" size={theme.space[4]} />
    </View>
  );
}

/** The notched balance ticket: ready credits on the stub, what they mean on the body. */
export function BalanceTicket({
  ready,
  title,
  body,
}: {
  ready: number;
  title: string;
  body: string;
}) {
  // At least this wide, and wider for a count of three digits or more: a fixed stub broke "120".
  const [stub, setStub] = useState(theme.space[16] + theme.space[5]);
  return (
    <View
      testID="balance-ticket"
      className="flex-row rounded-panel bg-tint-owner"
    >
      <View
        accessible
        accessibilityLabel={copy('{{count}} credits ready', { count: ready })}
        className="items-center justify-center border-r-2 border-dashed border-border-add-edge px-2 py-3"
        style={{ minWidth: theme.space[16] + theme.space[5] }}
        onLayout={(event) => setStub(event.nativeEvent.layout.width)}
      >
        <Text
          className="font-jakarta-extrabold text-credit-count text-ink-owner"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {String(ready)}
        </Text>
        <Text className="font-jakarta-bold text-ink-on-owner-tint type-metadata">
          ready
        </Text>
      </View>
      {(['top', 'bottom'] as const).map((edge) => (
        <View
          key={edge}
          className="absolute h-5 w-5 rounded-pill bg-canvas"
          style={{
            left: stub - theme.space[5] / 2,
            [edge]: -theme.space[5] / 2,
          }}
        />
      ))}
      <View className="min-w-0 flex-1 gap-1 px-4 py-3">
        <Text translate={false} className="text-ink-primary type-label">
          {title}
        </Text>
        <Text translate={false} className="text-ink-on-owner-tint type-caption">
          {body}
        </Text>
      </View>
    </View>
  );
}

/** The pay note's lock line under Pay and Continue paying. */
export function SecureLine() {
  return (
    <View className="flex-row items-center justify-center gap-2">
      <LockSimple size={theme.icon.small} color={theme.color.text.secondary} />
      <Text className="text-center text-ink-secondary type-caption">
        You’ll finish on PayMongo’s secure page.
      </Text>
    </View>
  );
}

type PurchaseLook = {
  word: string;
  stamp: 'hold' | 'ok' | 'bad' | 'off';
  /** Whether the history row opens that top-up's page. */
  opens: boolean;
};

/** Every purchase status the app knows. Legacy proof-flow statuses still read correctly. */
const PURCHASE: Record<string, PurchaseLook> = {
  pending: { word: 'Waiting for payment', stamp: 'hold', opens: true },
  confirmed: { word: 'Confirmed', stamp: 'ok', opens: true },
  failed: { word: 'Failed', stamp: 'bad', opens: true },
  cancelled: { word: 'Cancelled', stamp: 'off', opens: false },
  submitted: { word: 'In review', stamp: 'hold', opens: false },
  rejected: { word: 'Not confirmed', stamp: 'bad', opens: false },
};

/** A status the app has no word for shows neutrally and opens nothing, never as done. */
export function purchaseLook(status: string): PurchaseLook {
  const known = PURCHASE[status];
  if (known) return known;
  if (__DEV__) console.warn(`[credits] unmapped purchase status "${status}"`);
  return { word: 'Status unknown', stamp: 'off', opens: false };
}
