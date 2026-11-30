import { Redirect, router, useLocalSearchParams } from 'expo-router';
import {
  CheckCircle,
  CopySimple,
  Info,
  Package,
  Trash,
} from 'phosphor-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { FormField } from '@/components/ui/form-field';
import { useNarrow } from '@/components/ui/tab-kit';
import { PriceTag } from '@/components/ui/storefront';
import { signInset } from '@/features/auth/components/auth-sign';
import { loadBookingDateTimePicker } from '@/features/booking/booking-native';
import {
  DecorIcon,
  useOnline,
  WalletMark,
} from '@/features/booking/booking-ui';
import { manilaToday, peso } from '@/features/booking/draft';
import {
  isWallet,
  WALLETS,
  type EWallet,
  type PaymentMethod,
} from '@/features/booking/wallets';
import { copy } from '@/i18n/copy';
import { warn } from '@/stores/alert-store';
import { theme } from '@/theme/tokens';
import {
  codSummary,
  hoursFor,
  methodName,
  methodsFor,
  paySummary,
  settingsBody,
  weekLine,
  WEEKDAYS,
  type SettingsBody,
  type Settings,
} from './application';
import {
  errorText,
  useApplication,
  useOwnerSettings,
  usePricingPolicy,
  useSaveSettings,
} from './application-api';
import { backTo, FinePrint, OwnerOnly, useReveal } from './application-ui';
import { Resibo } from './earnings/earnings-ui';
import { FeeLine, Pushpin } from './journey/journey-kit';
import { clockTime, isoWeekday } from './owner-home';
import { Problem, Skeleton } from './owner-chrome';
import { RegSign } from './registration-kit';
import {
  BigDoor,
  CardEdge,
  DaySwitch,
  Drawer,
  MoneyRoute,
  Paalala,
  PayStandee,
  ShelfUnit,
  ShopDoor,
  Spot,
  SpotContext,
  Stage,
  StageSum,
  TimeChip,
  WeekTags,
  type Problem as Trouble,
} from './setup-kit';

const SECTIONS = {
  hours: {
    title: 'Pickup hours',
    sub: 'When shoppers can drop off and claim parcels.',
    save: 'Save hours',
  },
  capacity: {
    title: 'Parcel capacity',
    sub: 'How many parcels your store can hold at once.',
    save: 'Save capacity',
  },
  payments: {
    title: 'Payment methods',
    sub: 'How shoppers can pay your parcel fee.',
    save: 'Save payment methods',
  },
  fees: {
    title: 'Parcel fees',
    sub: 'What you charge to hold one parcel.',
    save: 'Save fees',
  },
  cod: {
    title: 'COD options',
    sub: 'How shoppers can cover cash-on-delivery parcels.',
    save: 'Save COD options',
  },
} as const;
type Section = keyof typeof SECTIONS;
const isSection = (value: unknown): value is Section =>
  typeof value === 'string' && value in SECTIONS;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const OFFLINE = 'Your settings cannot be saved until you reconnect.';
/** The narrowest screen (in dp at 1x text) where both time chips still fit beside their day. */
const CHIPS_BESIDE_DAY = 390;

/** One setup section, edited and saved on its own. The rest of the settings go back unchanged. */
export function SetupEditorScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const settings = useOwnerSettings();
  if (!isSection(section)) return <Redirect href="/store-owner/setup" />;
  if (settings.data)
    return <Editor section={section} settings={settings.data} />;
  return (
    <OwnerOnly>
      <AppScreen
        headerBleed
        inset={signInset('store-owner')}
        header={
          <RegSign
            name={copy(SECTIONS[section].title)}
            sub={copy(SECTIONS[section].sub)}
            onBack={backTo('/store-owner/setup')}
          />
        }
      >
        <View className="py-4">
          {settings.error ? (
            <Problem
              title="Your store settings could not load"
              body={settings.error.message}
              retry={() => void settings.refetch()}
            />
          ) : (
            <Skeleton />
          )}
        </View>
      </AppScreen>
    </OwnerOnly>
  );
}

/** What the owner has entered; turned into the request shape only on save. Times are `HH:MM`. */
type Hours = { open: boolean; opens: string; closes: string }[];
type Methods = {
  method: PaymentMethod;
  enabled: boolean;
  account: string;
  instructions: string;
}[];
type Cod = {
  deferred: boolean;
  deferredMax: string;
  premium: string;
  prepay: boolean;
  prepayMax: string;
  conversion: boolean;
  rate: string;
  mixed: boolean;
};

/** Where a problem is, in the owner's words: the day, the field, the card. */
function placeOf(key: string, methods: Methods) {
  const day = /^operating_hours\.(\d)/.exec(key);
  if (day) return copy(WEEKDAYS[Number(day[1])] ?? 'Pickup hours');
  const wallet = /^payment_methods\.(\d+)\./.exec(key);
  if (wallet) return methodName(methods[Number(wallet[1])]?.method ?? '');
  if (key.startsWith('operating_hours')) return copy('Pickup hours');
  if (key === 'max_parcel_capacity') return copy('Total parcel spaces');
  if (key === 'small_parcel_fee') return copy('Small parcel');
  if (key === 'medium_parcel_fee') return copy('Medium parcel');
  if (key.startsWith('payment_methods')) return copy('Payment methods');
  if ((DEFERRED_KEYS as readonly string[]).includes(key))
    return copy('Deferred COD');
  return copy('Prepay COD online');
}

function Editor({
  section,
  settings,
}: {
  section: Section;
  settings: Settings;
}) {
  const save = useSaveSettings();
  const online = useOnline();
  const { scrollRef, onScroll, target, reveal, has } = useReveal();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // The save may have landed: nothing to point at, only a note to check and press Save again.
  const [unsure, setUnsure] = useState(false);
  // A refusal with no field: said in the note, with the page's own name as its place.
  const [refusal, setRefusal] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  // Bumped on each refused Save, so the page scrolls up to the note it just pinned.
  const [noted, setNoted] = useState(0);
  const [hours, setHours] = useState<Hours>(() =>
    hoursFor(settings).map((d) => ({
      open: !d.is_closed,
      opens: d.opens_at ?? '',
      closes: d.closes_at ?? '',
    })),
  );
  const [capacity, setCapacity] = useState(
    String(settings.max_parcel_capacity),
  );
  // Whole pesos, as the server takes them: a saved "15.00" is typed onto the tag as 15.
  const [fees, setFees] = useState({
    small: String(Number(settings.small_parcel_fee)),
    medium: String(Number(settings.medium_parcel_fee)),
  });
  const methodRows = methodsFor(settings);
  const [methods, setMethods] = useState<Methods>(() =>
    methodRows.map((m) => ({
      method: m.method,
      enabled: m.is_enabled,
      account: m.account_identifier ?? '',
      instructions: m.instructions ?? '',
    })),
  );
  // An off facility saves as zero, so its fields start empty rather than showing "0.00".
  const [cod, setCod] = useState<Cod>(() => ({
    deferred: settings.deferred_cod_enabled,
    deferredMax: settings.deferred_cod_enabled
      ? settings.max_deferred_cod_amount
      : '',
    premium: settings.deferred_cod_enabled
      ? settings.deferred_cod_premium_rate
      : '',
    prepay: settings.digital_cod_prefunding_enabled,
    prepayMax: settings.digital_cod_prefunding_enabled
      ? settings.max_digital_cod_amount
      : '',
    conversion: settings.cod_conversion_enabled,
    rate: settings.cod_conversion_enabled ? settings.cod_conversion_rate : '',
    mixed: settings.mixed_cod_funding_enabled,
  }));
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => () => clearTimeout(flashTimer.current), []);
  useEffect(() => {
    if (noted) requestAnimationFrame(() => reveal('paalala'));
    // Only when a new note is pinned.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noted]);

  /** "Show me": scroll to the control, put TalkBack on it, and ring it once. */
  function show(key: string) {
    reveal(key);
    setFlash(key);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(
      () => setFlash(null),
      theme.motion.navigation * 4,
    );
  }

  /** This section's part of the request, or the problems that keep it from being sent. */
  function patch(): Partial<SettingsBody> | Record<string, string> {
    const problems: Record<string, string> = {};
    if (section === 'hours') {
      hours.forEach((d, i) => {
        if (!d.open) return;
        if (!TIME.test(d.opens) || !TIME.test(d.closes))
          problems[`operating_hours.${i}`] = copy(
            "Set {{day}}'s opening and closing times.",
            { day: WEEKDAYS[i]! },
          );
        else if (d.opens >= d.closes)
          problems[`operating_hours.${i}`] = copy(
            'Opening time must be before closing time.',
          );
      });
      if (Object.keys(problems).length) return problems;
      return {
        operating_hours: hours.map((d, i) =>
          d.open
            ? {
                weekday: i + 1,
                is_closed: false,
                opens_at: d.opens,
                closes_at: d.closes,
              }
            : {
                weekday: i + 1,
                is_closed: true,
                opens_at: null,
                closes_at: null,
              },
        ),
      };
    }
    if (section === 'capacity') {
      if (!/^\d+$/.test(capacity.trim()))
        return { max_parcel_capacity: copy('Enter a whole number.') };
      return { max_parcel_capacity: Number(capacity.trim()) };
    }
    if (section === 'fees') {
      // Whole pesos, as the server requires: a saved "15.00" still reads as 15.
      const money = /^\d+(\.0{1,2})?$/;
      if (!money.test(fees.small.trim()))
        problems.small_parcel_fee = copy('Enter a whole peso amount, like 15.');
      if (!money.test(fees.medium.trim()))
        problems.medium_parcel_fee = copy(
          'Enter a whole peso amount, like 20.',
        );
      if (Object.keys(problems).length) return problems;
      const small = Number(fees.small.trim());
      const medium = Number(fees.medium.trim());
      if (medium < small)
        return {
          medium_parcel_fee: copy(
            'The medium fee must be at least the small fee.',
          ),
        };
      return { small_parcel_fee: small, medium_parcel_fee: medium };
    }
    if (section === 'cod') return codPatch(cod, methodRows);
    if (!methods.some((m) => m.enabled))
      return { payment_methods: copy('Turn on at least one payment method.') };
    // A wallet that is on but has no number cannot be paid: accepting a booking that uses it
    // fails on the server (PAYMENT_RECEIVER_UNAVAILABLE), so it is asked for here instead.
    methods.forEach((m, i) => {
      if (m.method !== 'cash' && m.enabled && !m.account.trim())
        problems[`payment_methods.${i}.account_identifier`] = copy(
          'Enter your {{method}} number, or turn {{method}} off.',
          { method: methodName(m.method) },
        );
    });
    if (Object.keys(problems).length) return problems;
    // A wallet the owner removed is simply not sent; the server drops it.
    return {
      payment_methods: methods.map((m) => ({
        method: m.method,
        is_enabled: m.enabled,
        account_identifier: m.account.trim() || null,
        instructions: m.instructions.trim() || null,
      })),
    };
  }

  async function submit() {
    if (busy) return;
    setUnsure(false);
    setRefusal(null);
    const part = patch();
    const invalid = Object.values(part).some((v) => typeof v === 'string');
    if (invalid) {
      setErrors(part as Record<string, string>);
      setNoted((n) => n + 1);
      return;
    }
    setErrors({});
    setBusy(true);
    const outcome = await save(
      settingsBody(settings, part as Partial<SettingsBody>),
    );
    setBusy(false);
    if (outcome.ok) {
      router.back();
      return;
    }
    const { error } = outcome;
    const fields: Record<string, string> = {};
    if (error.status === 422)
      for (const [key, messages] of Object.entries(error.fields))
        if (messages[0]) fields[key] = messages[0];
    if (Object.keys(fields).length) setErrors(fields);
    else if (error.uncertain) setUnsure(true);
    else setRefusal(errorText(error));
    setNoted((n) => n + 1);
  }

  const { title, sub, save: saveLabel } = SECTIONS[section];
  const problems: Trouble[] = [
    ...Object.entries(errors).map(([key, message]) => ({
      key,
      place: placeOf(key, methods),
      message,
    })),
    ...(refusal
      ? [{ key: 'refusal', place: copy(title), message: refusal }]
      : []),
  ];
  const note = (
    <View ref={target('paalala')} collapsable={false}>
      <Paalala
        problems={problems}
        unsure={unsure}
        canShow={has}
        onShow={show}
      />
    </View>
  );
  return (
    <OwnerOnly>
      <SpotContext.Provider value={{ target, flash }}>
        <AppScreen
          headerBleed
          inset={signInset('store-owner')}
          scrollRef={scrollRef}
          onScroll={onScroll}
          header={
            <RegSign
              name={copy(title)}
              sub={copy(sub)}
              onBack={backTo('/store-owner/setup')}
              offline={copy(OFFLINE)}
            />
          }
        >
          <View className="gap-4 pb-4">
            {section === 'hours' ? (
              <HoursEditor
                hours={hours}
                onChange={setHours}
                errors={errors}
                note={note}
              />
            ) : section === 'capacity' ? (
              <CapacityEditor
                capacity={capacity}
                onChange={setCapacity}
                error={errors.max_parcel_capacity}
                note={note}
              />
            ) : section === 'fees' ? (
              <FeesEditor
                fees={fees}
                onChange={setFees}
                errors={errors}
                note={note}
              />
            ) : section === 'cod' ? (
              <CodEditor
                cod={cod}
                onChange={setCod}
                errors={errors}
                note={note}
              />
            ) : (
              <MethodsEditor
                methods={methods}
                onChange={setMethods}
                errors={errors}
                note={note}
              />
            )}
            {/* Save ends the page, after everything it saves. */}
            <View className="mt-1 gap-2 border-t border-dashed border-border-sand-edge pt-4">
              {!online ? (
                <Text className="text-center font-jakarta-semibold text-ink-secondary type-caption">
                  {copy(OFFLINE)}
                </Text>
              ) : null}
              <AppButton
                label={busy ? 'Saving…' : saveLabel}
                actor="store-owner"
                loading={busy}
                disabled={busy}
                onPress={() => void submit()}
              />
            </View>
          </View>
        </AppScreen>
      </SpotContext.Provider>
    </OwnerOnly>
  );
}

/**
 * A row whose whole width toggles, so the target is the row rather than the small native switch.
 * The switch only shows the state; the row carries the role, the name and `checked`.
 */
function ToggleRow({
  title,
  detail,
  value,
  onChange,
  sub = false,
}: {
  /** What the switch does ("Accept GCash"): drawn, and its accessible name. */
  title: string;
  detail?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  /** A term inside an open service: shorter, under a dashed rule. */
  sub?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      className={`flex-row items-center gap-3 px-4 active:bg-pressed-row ${sub ? 'min-h-target border-t border-dashed border-border-sand-edge py-2' : 'min-h-prominent py-3'}`}
    >
      <View className="min-w-0 flex-1">
        <Text
          translate={false}
          className="font-jakarta-extrabold text-ink-primary type-card-title"
        >
          {title}
        </Text>
        {detail ? (
          <Text translate={false} className="text-ink-secondary type-caption">
            {detail}
          </Text>
        ) : null}
      </View>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Switch
          value={value}
          trackColor={{
            false: theme.color.border.field,
            true: theme.color.action.owner,
          }}
          thumbColor={theme.color.surface.default}
        />
      </View>
    </Pressable>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

function HoursEditor({
  hours,
  onChange,
  errors,
  note,
}: {
  hours: Hours;
  onChange: (next: Hours) => void;
  errors: Record<string, string>;
  note: ReactNode;
}) {
  // Two time chips beside the day leave each about 68pt at 390 (less the day, the switch and the
  // gaps), just enough for "12:30 PM" in bold caption; below that they drop under the day.
  const narrow = useNarrow(CHIPS_BESIDE_DAY);
  // What the copy button just did, said where it was pressed. It describes the hours only until
  // they next change, so any edit clears it.
  const [copied, setCopied] = useState<string | null>(null);
  const update = (i: number, change: Partial<Hours[number]>) => {
    setCopied(null);
    onChange(hours.map((d, j) => (j === i ? { ...d, ...change } : d)));
  };
  const monday = hours[0]!;
  const mondaySet =
    monday.open && TIME.test(monday.opens) && TIME.test(monday.closes);
  function copyMonday() {
    onChange(hours.map(() => ({ ...monday })));
    setCopied(
      copy(
        'Every day now opens {{opens}} to {{closes}}. Turn off the days you close.',
        { opens: clockTime(monday.opens), closes: clockTime(monday.closes) },
      ),
    );
  }
  // Android's own clock dialog. Its Material 3 form would need the app theme to inherit
  // Theme.Material3 (a native rebuild), so this is the default one. The time is wall-clock
  // HH:MM: it goes in and comes out in device-local time, so no zone is involved.
  async function pick(i: number, end: 'opens' | 'closes') {
    try {
      const DateTimePickerAndroid = await loadBookingDateTimePicker();
      const [h = 0, m = 0] = (
        hours[i]![end] || (end === 'opens' ? '08:00' : '20:00')
      )
        .split(':')
        .map(Number);
      const value = new Date();
      value.setHours(h, m, 0, 0);
      DateTimePickerAndroid.open({
        value,
        mode: 'time',
        is24Hour: false,
        onError: (error) => warn(error.message, { sticky: true }),
        onValueChange: (_event, date) => {
          update(i, {
            [end]: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
          });
        },
      });
    } catch (error) {
      warn((error as Error).message, { sticky: true });
    }
  }
  const opens = hours.map((d) => d.open);
  // The big sign is today's, on the Philippine calendar (never toLocaleString: Hermes).
  const today = hours[isoWeekday(manilaToday()) - 1]!;
  const todaySet = TIME.test(today.opens) && TIME.test(today.closes);
  const todayLine = !today.open
    ? copy('Closed today')
    : todaySet
      ? copy('Today · {{opens}} – {{closes}}', {
          opens: clockTime(today.opens),
          closes: clockTime(today.closes),
        })
      : copy('Today · Set its times');
  const openDays = opens.filter(Boolean).length;
  return (
    <>
      <Stage
        tint="owner"
        label={copy('Door sign: {{today}}. {{count}} open days this week.', {
          today: today.open ? copy('open today') : copy('closed today'),
          count: openDays,
        })}
      >
        <BigDoor open={today.open} today={todayLine} />
        <WeekTags opens={opens} />
      </Stage>
      <StageSum summary={weekLine(opens)} />
      {note}
      {errors.operating_hours ? (
        <Text className="text-danger-foreground type-caption">
          {errors.operating_hours}
        </Text>
      ) : null}
      <Spot k="operating_hours">
        <View
          className="overflow-hidden rounded-card border-2 border-action-owner bg-decor-notePaper"
          style={{ boxShadow: theme.shadow.pinnedNote }}
        >
          <View className="items-center px-4 pb-2 pt-3">
            <Text
              accessibilityRole="header"
              className="font-jakarta-extrabold text-ink-owner type-section-title"
            >
              Bukas kami
            </Text>
            <Text className="text-center font-jakarta-semibold text-ink-secondary type-metadata">
              Shoppers see these hours on your store page
            </Text>
          </View>
          {hours.map((d, i) => {
            const day = WEEKDAYS[i]!;
            const error = errors[`operating_hours.${i}`];
            const chips = (
              <View className="min-w-0 flex-1 flex-row items-center gap-1">
                <TimeChip
                  name={copy('{{day}} opens', { day })}
                  time={TIME.test(d.opens) ? clockTime(d.opens) : null}
                  bad={!!error}
                  onPress={() => void pick(i, 'opens')}
                />
                <Text className="font-jakarta-bold text-ink-secondary type-caption">
                  –
                </Text>
                <TimeChip
                  name={copy('{{day}} closes', { day })}
                  time={TIME.test(d.closes) ? clockTime(d.closes) : null}
                  bad={!!error}
                  onPress={() => void pick(i, 'closes')}
                />
              </View>
            );
            return (
              <Spot key={day} k={`operating_hours.${i}`}>
                <View
                  accessibilityLabel={copy(day)}
                  className={`gap-1 border-t border-dashed border-border-sand-edge py-2 pl-4 pr-2 ${error ? 'bg-danger-surface' : ''}`}
                >
                  <View className="min-h-target flex-row items-center gap-2">
                    <Text
                      translate={false}
                      className={`font-jakarta-extrabold type-card-title ${d.open ? 'text-ink-primary' : 'text-ink-secondary'}`}
                      style={{ width: theme.space[12] }}
                    >
                      {copy(day.slice(0, 3))}
                    </Text>
                    {d.open ? (
                      narrow ? (
                        <View className="flex-1" />
                      ) : (
                        chips
                      )
                    ) : (
                      <Text className="min-w-0 flex-1 font-jakarta-semibold text-ink-secondary type-caption">
                        Closed all day
                      </Text>
                    )}
                    <DaySwitch
                      day={day}
                      open={d.open}
                      onChange={(open) => update(i, { open })}
                    />
                  </View>
                  {d.open && narrow ? (
                    <View
                      style={{ paddingLeft: theme.space[12] + theme.space[2] }}
                    >
                      {chips}
                    </View>
                  ) : null}
                  {error ? (
                    <Text
                      accessibilityLiveRegion="polite"
                      className="font-jakarta-semibold text-danger-ink type-caption"
                    >
                      {error}
                    </Text>
                  ) : null}
                </View>
              </Spot>
            );
          })}
        </View>
      </Spot>
      <View className="gap-2">
        <AppButton
          label="Use Monday's hours every day"
          actor="store-owner"
          variant="sand"
          size="compact"
          icon={CopySimple}
          disabled={!mondaySet}
          onPress={copyMonday}
        />
        {!mondaySet ? (
          <Text className="text-ink-secondary type-caption">
            {"Set Monday's hours first."}
          </Text>
        ) : null}
        {copied ? (
          <View
            accessibilityLiveRegion="polite"
            className="flex-row items-start gap-2 rounded-card bg-success-surface px-3 py-3"
          >
            <DecorIcon
              icon={CheckCircle}
              size={theme.icon.medium}
              color={theme.color.status.success.foreground}
            />
            <Text className="min-w-0 flex-1 font-jakarta-semibold text-ink-on-success-surface type-caption">
              {copied}
            </Text>
          </View>
        ) : null}
      </View>
      <FinePrint icon={Info}>
        {openDays === 0
          ? copy('Flip a day’s sign to Bukas, then tap its times.')
          : copy('Tap a time to change it.')}
      </FinePrint>
    </>
  );
}

function CapacityEditor({
  capacity,
  onChange,
  error,
  note,
}: {
  capacity: string;
  onChange: (next: string) => void;
  error?: string;
  note: ReactNode;
}) {
  const n = Number.parseInt(capacity, 10) || 0;
  // The steppers stay inside the server's range; typing is checked on Save.
  const step = (by: number) =>
    onChange(String(Math.max(1, Math.min(100, n + by))));
  return (
    <>
      <Stage
        tint="sand"
        label={copy('Your shelf: {{count}} parcel spaces', { count: n })}
      >
        <View className="pb-6">
          <ShelfUnit count={n} />
        </View>
      </Stage>
      <Spot k="max_parcel_capacity" className="-mt-12">
        <View
          className={`gap-3 rounded-panel bg-surface px-4 pb-4 pt-4 ${error ? 'border-2 border-danger-foreground' : 'border border-border'}`}
          style={{ boxShadow: theme.shadow.pinnedNote }}
        >
          <Text className="text-center font-jakarta-semibold text-ink-primary type-caption">
            Total parcel spaces
          </Text>
          <View className="flex-row items-center justify-center gap-3">
            <Stepper sign="-" onPress={() => step(-1)} />
            <TextInput
              accessibilityLabel={copy('Total parcel spaces')}
              value={capacity}
              onChangeText={onChange}
              keyboardType="number-pad"
              maxLength={3}
              placeholder="10"
              placeholderTextColor={theme.color.text.secondary}
              className={`min-w-0 flex-1 border-b-4 text-center font-jakarta-extrabold type-credit-count ${error ? 'border-danger-foreground text-danger-ink' : 'border-action-owner text-ink-primary'}`}
              style={{
                fontVariant: ['tabular-nums'],
                maxWidth: theme.space[16] * 2,
              }}
            />
            <Stepper sign="+" onPress={() => step(1)} />
          </View>
          {error ? (
            <Text
              accessibilityLiveRegion="polite"
              className="text-center font-jakarta-semibold text-danger-ink type-caption"
            >
              {error}
            </Text>
          ) : (
            <Text className="text-center text-ink-secondary type-caption">
              Count only the space you can keep safe and dry. Between 1 and 100.
            </Text>
          )}
        </View>
      </Spot>
      {note}
      <FinePrint icon={Package}>
        {copy(
          'Accepting a booking holds one space for each of its parcels until it is claimed.',
        )}
      </FinePrint>
    </>
  );
}

function Stepper({ sign, onPress }: { sign: '-' | '+'; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy(
        sign === '-' ? 'One fewer space' : 'One more space',
      )}
      onPress={onPress}
      className="h-prominent w-prominent items-center justify-center rounded-pill border border-border-sand-edge bg-sand-button active:opacity-70"
    >
      <Text className="font-jakarta-extrabold text-ink-primary type-auth-title">
        {sign === '-' ? '−' : '+'}
      </Text>
    </Pressable>
  );
}

function FeesEditor({
  fees,
  onChange,
  errors,
  note,
}: {
  fees: { small: string; medium: string };
  onChange: (next: { small: string; medium: string }) => void;
  errors: Record<string, string>;
  note: ReactNode;
}) {
  const policy = usePricingPolicy().data;
  const store = useApplication().data?.name;
  const range = (min?: string, max?: string) =>
    min && max
      ? copy('Allowed: {{min}} to {{max}}', { min: peso(min), max: peso(max) })
      : undefined;
  const whole = (v: string) =>
    /^\d+(\.0{1,2})?$/.test(v.trim()) ? Number(v.trim()) : null;
  const small = whole(fees.small);
  const medium = whole(fees.medium);
  const known = [small, medium].filter((v): v is number => v !== null);
  const from = known.length ? Math.min(...known) : null;
  return (
    <>
      <Stage tint="cork" label={copy('Your parcel fees')} live>
        <View className="flex-row gap-4 pb-2 pt-4">
          <FeeTag
            k="small_parcel_fee"
            label={copy('Small parcel')}
            value={fees.small}
            onChange={(small) => onChange({ ...fees, small })}
            range={range(policy?.small_fee_min, policy?.small_fee_max)}
            error={errors.small_parcel_fee}
            tilt={-2}
            rust
          />
          <FeeTag
            k="medium_parcel_fee"
            label={copy('Medium parcel')}
            value={fees.medium}
            onChange={(medium) => onChange({ ...fees, medium })}
            range={range(policy?.medium_fee_min, policy?.medium_fee_max)}
            error={errors.medium_parcel_fee}
            tilt={2}
          />
        </View>
      </Stage>
      <StageSum
        summary={
          from === null
            ? {
                lead: copy('Type each fee on its tag'),
                sub: copy('Whole pesos'),
              }
            : {
                lead: copy('Shoppers pay from '),
                em: peso(from),
                after: copy(' a parcel'),
                sub: copy('Small {{small}} · Medium {{medium}}', {
                  small: small === null ? '–' : peso(small),
                  medium: medium === null ? '–' : peso(medium),
                }),
              }
        }
      />
      {note}
      {from !== null ? (
        <View className="flex-row items-center gap-3 rounded-panel border border-border bg-surface px-4 py-3">
          <View className="min-w-0 flex-1">
            <Text
              translate={false}
              className="font-jakarta-extrabold text-ink-primary type-caption"
            >
              {store ?? copy('Your store')}
            </Text>
            <Text className="text-ink-secondary type-metadata">
              How your price reads on the map
            </Text>
          </View>
          <PriceTag label={copy('From')} amount={peso(from)} />
        </View>
      ) : null}
      <Resibo
        title={copy('What a shopper pays you')}
        sub={copy('Per parcel, paid to your store')}
      >
        <View className="gap-2 pt-3">
          <FeeLine
            label={copy('Small parcel')}
            value={small === null ? '–' : peso(small)}
          />
          <FeeLine
            label={copy('Medium parcel')}
            value={medium === null ? '–' : peso(medium)}
          />
        </View>
      </Resibo>
    </>
  );
}

/** A peach price tag pinned to the cork board, its peso amount typed straight onto it. */
function FeeTag({
  k,
  label,
  value,
  onChange,
  range,
  error,
  tilt,
  rust = false,
}: {
  k: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  range?: string;
  error?: string;
  tilt: number;
  rust?: boolean;
}) {
  return (
    <Spot k={k} className="min-w-0 flex-1">
      <View
        className={`items-center gap-1 rounded-card bg-accent-peach px-2 pb-3 pt-6 ${error ? 'border-4 border-danger-foreground' : ''}`}
        style={{
          boxShadow: theme.shadow.pinnedNote,
          transform: [{ rotate: `${tilt}deg` }],
        }}
      >
        <Pushpin tone={rust ? 'rust' : 'amber'} />
        <Text className="text-center font-jakarta-extrabold text-decor-onCoin type-tag-word">
          {label}
        </Text>
        <View className="flex-row items-baseline justify-center border-b-2 border-decor-onCoin px-2">
          <Text className="font-jakarta-extrabold text-decor-onCoin type-auth-title">
            ₱
          </Text>
          <TextInput
            accessibilityLabel={copy('{{label}} fee in pesos', { label })}
            value={value}
            onChangeText={onChange}
            keyboardType="number-pad"
            maxLength={3}
            className="min-w-0 text-center font-jakarta-extrabold text-decor-onCoin type-credit-count"
            style={{ fontVariant: ['tabular-nums'], minWidth: theme.space[12] }}
          />
        </View>
        {range ? (
          <Text className="text-center font-jakarta-semibold text-decor-onCoin type-metadata">
            {range}
          </Text>
        ) : null}
        {error ? (
          <Text
            accessibilityLiveRegion="polite"
            className="text-center font-jakarta-semibold text-danger-ink type-metadata"
          >
            {error}
          </Text>
        ) : null}
      </View>
    </Spot>
  );
}

/**
 * One card per method, opening on its counter sign: cash is always listed; the e-wallets are the
 * ones the owner added, each removable, and the rest of the catalogue is offered below to add.
 */
function MethodsEditor({
  methods,
  onChange,
  errors,
  note,
}: {
  methods: Methods;
  onChange: (next: Methods) => void;
  errors: Record<string, string>;
  note: ReactNode;
}) {
  const update = (i: number, change: Partial<Methods[number]>) =>
    onChange(methods.map((m, j) => (j === i ? { ...m, ...change } : m)));
  const addable = WALLETS.filter((w) => !methods.some((m) => m.method === w));
  const add = (method: EWallet) =>
    onChange([
      ...methods,
      { method, enabled: true, account: '', instructions: '' },
    ]);
  const door = methods.map((m) => ({
    method: m.method,
    on: m.enabled,
    account: m.account,
  }));
  const names = methods
    .filter((m) => m.enabled)
    .map((m) => methodName(m.method));
  return (
    <>
      <Stage
        tint="sand"
        label={copy('Your door: {{methods}}', {
          methods: names.join(', ') || copy('no payment methods yet'),
        })}
      >
        <View className="pb-4">
          <ShopDoor methods={door} addable={addable[0]} />
        </View>
      </Stage>
      <StageSum summary={paySummary(names)} />
      {note}
      <Spot k="payment_methods" className="gap-3">
        {errors.payment_methods ? (
          <Text
            accessibilityLiveRegion="polite"
            className="font-jakarta-semibold text-danger-ink type-caption"
          >
            {errors.payment_methods}
          </Text>
        ) : null}
        {methods.map((m, i) => {
          const method = m.method;
          const name = methodName(method);
          const wallet = isWallet(method);
          const key = `payment_methods.${i}.account_identifier`;
          return (
            <Spot key={method} k={key}>
              <View className="overflow-hidden rounded-panel bg-surface">
                <PayStandee
                  method={method}
                  on={m.enabled}
                  account={m.account}
                />
                <ToggleRow
                  value={m.enabled}
                  onChange={(enabled) => update(i, { enabled })}
                  title={copy('Accept {{method}}', { method: name })}
                  detail={
                    wallet
                      ? copy('Shoppers send it to your {{method}} number.', {
                          method: name,
                        })
                      : copy('Shoppers pay at your counter.')
                  }
                />
                {m.enabled && wallet ? (
                  <View className="gap-3 px-4 pb-4">
                    <FormField
                      actor="store-owner"
                      required
                      label={copy('{{method}} number', { method: name })}
                      value={m.account}
                      onChangeText={(account) => update(i, { account })}
                      error={errors[key]}
                      keyboardType="phone-pad"
                      placeholder="0917 123 4567"
                      maxLength={255}
                    />
                    <FormField
                      actor="store-owner"
                      variant="parcel"
                      multiline
                      label={copy('Note for shoppers (optional)')}
                      value={m.instructions}
                      onChangeText={(instructions) =>
                        update(i, { instructions })
                      }
                      error={errors[`payment_methods.${i}.instructions`]}
                      placeholder="e.g. Send a screenshot after paying."
                      maxLength={1000}
                    />
                  </View>
                ) : null}
                {wallet ? (
                  <View className="items-start px-2 pb-2">
                    <AppButton
                      label={copy('Remove {{method}}', { method: name })}
                      actor="store-owner"
                      variant="ghost"
                      tone="danger"
                      icon={Trash}
                      onPress={() =>
                        onChange(methods.filter((_, j) => j !== i))
                      }
                    />
                  </View>
                ) : null}
                <CardEdge on={m.enabled} bad={!!errors[key]} />
              </View>
            </Spot>
          );
        })}
      </Spot>
      {addable.map((w) => (
        <Pressable
          key={w}
          accessibilityRole="button"
          accessibilityLabel={copy('Add {{method}}', { method: methodName(w) })}
          onPress={() => add(w)}
          className="min-h-prominent flex-row items-center justify-center gap-3 rounded-panel border-2 border-dashed border-border-add-edge bg-canvas px-4 active:bg-surface"
        >
          <WalletMark provider={w} size={theme.space[6] + 4} />
          <Text
            translate={false}
            className="font-jakarta-bold text-ink-owner type-label"
          >
            {copy('Add {{method}}', { method: methodName(w) })}
          </Text>
        </Pressable>
      ))}
    </>
  );
}

/** Which settings each COD card answers for: a problem with any of them marks its card. */
const DEFERRED_KEYS = [
  'deferred_cod_enabled',
  'max_deferred_cod_amount',
  'deferred_cod_premium_rate',
] as const;
const PREPAY_KEYS = [
  'digital_cod_prefunding_enabled',
  'max_digital_cod_amount',
  'cod_conversion_rate',
  'mixed_cod_funding_enabled',
] as const;

const MONEY = /^\d+(\.\d{1,2})?$/;
const positive = (value: string) =>
  MONEY.test(value.trim()) && Number(value.trim()) > 0;

/**
 * The COD part of the request, or what keeps it from being sent. The server stays the judge of
 * the policy ranges; these checks only catch what the owner can fix here or in Payment methods.
 */
function codPatch(
  cod: Cod,
  saved: ReturnType<typeof methodsFor>,
): Partial<SettingsBody> | Record<string, string> {
  const problems: Record<string, string> = {};
  const on = (method: string) =>
    saved.some(
      (m) =>
        m.method === method &&
        m.is_enabled &&
        (method === 'cash' || !!m.account_identifier),
    );
  if (cod.deferred) {
    // Every COD parcel deferred leaves only the fee, and that is paid in cash at pickup.
    if (!on('cash'))
      problems.deferred_cod_enabled = copy(
        'Turn on cash in Payment methods first: Deferred COD fees are paid in cash at pickup.',
      );
    if (!positive(cod.deferredMax))
      problems.max_deferred_cod_amount = copy(
        'Enter the most you will advance, like 1000.',
      );
    if (!MONEY.test(cod.premium.trim()))
      problems.deferred_cod_premium_rate = copy(
        'Enter a percentage like 3 or 2.50.',
      );
  }
  if (cod.prepay) {
    if (!WALLETS.some(on))
      problems.digital_cod_prefunding_enabled = copy(
        'Turn on an e-wallet with your number in Payment methods first.',
      );
    if (!positive(cod.prepayMax))
      problems.max_digital_cod_amount = copy(
        'Enter the largest COD a shopper can prepay, like 5000.',
      );
    if (cod.conversion && !MONEY.test(cod.rate.trim()))
      problems.cod_conversion_rate = copy('Enter a percentage like 2 or 1.50.');
    if (cod.mixed && !on('cash'))
      problems.mixed_cod_funding_enabled = copy(
        'Turn on cash in Payment methods first: a split payment is part cash.',
      );
  }
  if (Object.keys(problems).length) return problems;
  return {
    deferred_cod_enabled: cod.deferred,
    max_deferred_cod_amount: cod.deferred ? Number(cod.deferredMax.trim()) : 0,
    deferred_cod_premium_rate: cod.deferred ? Number(cod.premium.trim()) : 0,
    digital_cod_prefunding_enabled: cod.prepay,
    max_digital_cod_amount: cod.prepay ? Number(cod.prepayMax.trim()) : 0,
    cod_conversion_enabled: cod.prepay && cod.conversion,
    cod_conversion_rate:
      cod.prepay && cod.conversion ? Number(cod.rate.trim()) : 0,
    mixed_cod_funding_enabled: cod.prepay && cod.mixed,
  };
}

/** A COD switch's problem, read out when it appears; each is fixed in Payment methods, so it links there. */
function FieldProblem({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <View className="gap-1 px-4 pb-3">
      <Text
        accessibilityLiveRegion="polite"
        className="font-jakarta-semibold text-danger-ink type-caption"
      >
        {message}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          router.push({
            pathname: '/store-owner/setup/[section]',
            params: { section: 'payments' },
          })
        }
        className="min-h-target justify-center self-start active:opacity-70"
      >
        <Text className="font-jakarta-bold text-ink-owner underline type-caption">
          Open payment methods
        </Text>
      </Pressable>
    </View>
  );
}

/** Deferred COD and Prepay COD online, each a card that shows its money route and opens its terms. */
function CodEditor({
  cod,
  onChange,
  errors,
  note,
}: {
  cod: Cod;
  onChange: (next: Cod) => void;
  errors: Record<string, string>;
  note: ReactNode;
}) {
  const policy = usePricingPolicy().data;
  const update = (change: Partial<Cod>) => onChange({ ...cod, ...change });
  const suggestedRate = policy?.conversion_rate_default ?? '';
  const percent = (min?: string, max?: string) =>
    min && max
      ? copy('Allowed: {{min}}% to {{max}}%.', { min, max })
      : undefined;
  const deferredBad = DEFERRED_KEYS.some((k) => errors[k]);
  const prepayBad = PREPAY_KEYS.some((k) => errors[k]);
  return (
    <>
      <Stage
        tint="warn"
        label={copy(
          'Your cash drawer: Deferred COD {{deferred}}, Prepay online {{prepay}}',
          {
            deferred: cod.deferred ? copy('on') : copy('off'),
            prepay: cod.prepay ? copy('on') : copy('off'),
          },
        )}
      >
        <View className="pb-4">
          <Drawer deferred={cod.deferred} prepay={cod.prepay} />
        </View>
      </Stage>
      <StageSum summary={codSummary(cod.deferred, cod.prepay)} />
      {note}
      <Spot k="deferred_cod_enabled">
        <View className="overflow-hidden rounded-panel bg-surface">
          <MoneyRoute kind="deferred" on={cod.deferred} />
          <ToggleRow
            value={cod.deferred}
            onChange={(deferred) =>
              update({
                deferred,
                // A fresh switch-on starts from the policy's suggested premium.
                premium:
                  deferred && !cod.premium
                    ? (policy?.deferred_premium_rate_default ?? '')
                    : cod.premium,
              })
            }

            title={copy('Offer Deferred COD')}
            detail={copy(
              'You pay the courier; an On-Demand shopper repays you at pickup.',
            )}
          />
          <FieldProblem message={errors.deferred_cod_enabled} />
          {cod.deferred ? (
            <View className="gap-3 px-4 pb-4">
              <Spot k="max_deferred_cod_amount">
                <FormField
                  actor="store-owner"
                  required
                  label={copy('Most you will advance per parcel (₱)')}
                  value={cod.deferredMax}
                  onChangeText={(deferredMax) => update({ deferredMax })}
                  error={errors.max_deferred_cod_amount}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 1000"
                  maxLength={9}
                />
              </Spot>
              <Spot k="deferred_cod_premium_rate">
                <FormField
                  actor="store-owner"
                  required
                  label={copy('Deferred COD premium (%)')}
                  helper={percent(
                    policy?.deferred_premium_rate_min,
                    policy?.deferred_premium_rate_max,
                  )}
                  value={cod.premium}
                  onChangeText={(premium) => update({ premium })}
                  error={errors.deferred_cod_premium_rate}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 3"
                  maxLength={6}
                />
              </Spot>
            </View>
          ) : null}
          <CardEdge on={cod.deferred} bad={deferredBad} />
        </View>
      </Spot>
      <Spot k="digital_cod_prefunding_enabled">
        <View className="overflow-hidden rounded-panel bg-surface">
          <MoneyRoute kind="prepay" on={cod.prepay} />
          <ToggleRow
            value={cod.prepay}
            onChange={(prepay) =>
              // A fresh switch-on charges the conversion fee by default, at the policy's suggested
              // rate; the owner can still turn the fee off.
              update(
                prepay && !cod.prepay
                  ? {
                      prepay,
                      conversion: true,
                      rate: cod.rate || suggestedRate,
                    }
                  : { prepay },
              )
            }

            title={copy('Offer Prepay COD online')}
            detail={copy(
              'Shoppers send the COD amount to your e-wallet before the parcel arrives.',
            )}
          />
          <FieldProblem message={errors.digital_cod_prefunding_enabled} />
          {cod.prepay ? (
            <View>
              <View className="px-4 pb-3">
                <Spot k="max_digital_cod_amount">
                  <FormField
                    actor="store-owner"
                    required
                    label={copy('Largest COD a shopper can prepay (₱)')}
                    value={cod.prepayMax}
                    onChangeText={(prepayMax) => update({ prepayMax })}
                    error={errors.max_digital_cod_amount}
                    keyboardType="decimal-pad"
                    placeholder="e.g. 5000"
                    maxLength={12}
                  />
                </Spot>
              </View>
              <ToggleRow
                sub
                value={cod.conversion}
                onChange={(conversion) =>
                  update({
                    conversion,
                    rate: conversion && !cod.rate ? suggestedRate : cod.rate,
                  })
                }
                title={copy('Charge a conversion fee')}
              />
              {cod.conversion ? (
                <View className="px-4 pb-3">
                  <Spot k="cod_conversion_rate">
                    <FormField
                      actor="store-owner"
                      required
                      label={copy('Conversion fee (%)')}
                      helper={percent(
                        policy?.conversion_rate_min,
                        policy?.conversion_rate_max,
                      )}
                      value={cod.rate}
                      onChangeText={(rate) => update({ rate })}
                      error={errors.cod_conversion_rate}
                      keyboardType="decimal-pad"
                      placeholder="e.g. 2"
                      maxLength={6}
                    />
                  </Spot>
                </View>
              ) : null}
              <Spot k="mixed_cod_funding_enabled">
                <ToggleRow
                  sub
                  value={cod.mixed}
                  onChange={(mixed) => update({ mixed })}

                  title={copy('Allow split COD payment')}
                  detail={copy(
                    'Part online, the rest in cash at your counter.',
                  )}
                />
                <FieldProblem message={errors.mixed_cod_funding_enabled} />
              </Spot>
            </View>
          ) : null}
          <CardEdge on={cod.prepay} bad={prepayBad} />
        </View>
      </Spot>
      <FinePrint icon={Info}>
        {copy('Deferred COD is only for eligible On-Demand bookings.')}
      </FinePrint>
    </>
  );
}
