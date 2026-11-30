import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Keyboard,
  View,
  type View as ViewNode,
} from 'react-native';
import {
  ArrowsLeftRight,
  CheckCircle,
  Trash,
  WarningCircle,
} from 'phosphor-react-native';
import { theme } from '@/theme/tokens';
import { copy } from '@/i18n/copy';
import { decide } from '@/stores/decision-store';
import { router, useFocusEffect } from 'expo-router';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { loadBookingDateTimePicker } from './booking-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { useSession } from '@/features/auth/session-provider';
import { bookingApi, BookingApiError, type CreateBooking } from './booking-api';
import {
  BookingPage,
  backOrReplace,
  Notice,
  Recovery,
  useOnline,
} from './booking-ui';
import {
  BookingSign,
  ParcelLine,
  unavailableCopy,
  type BoxState,
} from './booking-line';
import {
  BoardNotice,
  bookingLabels,
  BookingTypeStep,
  ParcelCountStep,
} from './booking-setup';
import {
  addDays,
  daysBetween,
  deferredCashFee,
  emptyDraft,
  emptyParcel,
  expectedWindowMaxDays,
  manilaToday,
  parcelSchema,
  payload,
  validateParcel,
  type BookingType,
  type Draft,
  type ParcelDraft,
} from './draft';
import { isMethod, PAYMENT_METHODS } from './wallets';
import { mutateOnce } from './recovery';
import { readDraft, removeDraft, saveDraft } from './draft-memory';
import {
  ParcelDetailsStep,
  visibleParcelErrors,
  type ParcelValidation,
} from './parcel-details-step';
import { useParcelKeyboard, type ParcelControl } from './use-parcel-keyboard';
import {
  CASH_ONLY_STORE,
  CASH_UNSUPPORTED,
  digitalCodOverLimit,
  hasCodFunding,
  offersFunding,
  PaymentChoicesStep,
} from './payment-choices-step';
import { ReviewBookingStep } from './review-booking-step';

/** People's names for the booking fields the server can refuse, by their key under a parcel. */
const FIELD_NAMES: Record<string, string> = {
  cod_amount: 'COD amount',
  'cod_funding.digital_cod_amount': 'COD paid online',
  'cod_funding.cash_cod_amount': 'COD paid in cash',
  'cod_funding.digital_payment_provider': 'COD wallet',
  size_category: 'size',
  content_category: 'what’s inside',
  courier_name: 'courier',
  tracking_number: 'tracking number',
  description: 'description',
  expected_from: 'expected arrival',
  expected_until: 'expected arrival',
  notes: 'Notes',
};
/** "Parcel 1 COD amount", never the server's "parcels.0.cod_amount". */
function fieldName(field: string) {
  const parcel = /^parcels\.(\d+)\.(.+)$/.exec(field);
  if (!parcel) return FIELD_NAMES[field] ?? 'Booking';
  return `Parcel ${Number(parcel[1]) + 1} ${FIELD_NAMES[parcel[2]!] ?? 'details'}`;
}
/** Laravel's default "The parcels.0.cod amount field …" opens with the raw key: say "This field". */
const plainMessage = (message: string) =>
  message.replace(/^The [a-z0-9_. ]+ field\b/i, 'This field');

const stepNames = [
  'Booking type',
  'How many',
  'Parcel',
  'How will you pay?',
  'Check and send',
];
const draftSchema = z.object({
  type: z.enum(['walk_in', 'pre_scheduled', 'on_demand']).nullable(),
  parcels: z.array(parcelSchema).min(1).max(5),
  method: z.enum(PAYMENT_METHODS).nullable(),
  notes: z.string().max(2000),
});
/** The order a parcel's answers appear on its tag, so Show me goes to the first one on screen. */
const fieldOrder: ParcelControl[] = [
  'category',
  'size',
  'isCod',
  'codAmount',
  'expectedFrom',
  'expectedUntil',
  'courier',
  'tracking',
  'description',
  'notes',
];

/** A problem the footer's own button raised, shown right above it with a way to the control. */
type Strip = { message: string; reveal?: () => void; page?: string };

function FixStrip({ strip }: { strip: Strip }) {
  return (
    <View
      accessibilityRole="alert"
      className="flex-row items-center gap-2 rounded-card bg-warning-surface py-1 pl-3 pr-1"
    >
      <WarningCircle
        size={theme.icon.medium}
        color={theme.booking.color.scheduled}
      />
      <Text className="min-w-0 flex-1 py-2 font-jakarta-semibold text-ink-primary type-caption">
        {strip.message}
      </Text>
      {strip.reveal ? (
        <AppButton
          label="Show me"
          variant="ghost"
          size="compact"
          onPress={strip.reveal}
        />
      ) : null}
    </View>
  );
}

/** Why the footer's button is off, said right above it. */
function Reason({ children }: { children: string }) {
  return (
    <Text className="text-center text-ink-secondary type-caption">
      {children}
    </Text>
  );
}

export function BookingWizard({ storeId }: { storeId: number }) {
  const account = useSession().user?.id ?? 0;
  const queryClient = useQueryClient();
  const online = useOnline();
  const form = useForm<Draft>({
    resolver: zodResolver(draftSchema),
    defaultValues: readDraft(account, storeId) ?? emptyDraft(),
  });
  const draft = useWatch({ control: form.control }) as Draft;
  const [step, setStep] = useState(0);
  const [parcelIndex, setParcelIndex] = useState(0);
  const [returnToReview, setReturnToReview] = useState(false);
  const [ack, setAck] = useState('');
  const [error, setError] = useState('');
  const [raised, setStrip] = useState<Strip | null>(null);
  const [parcelValidation, setParcelValidation] = useState<ParcelValidation>(
    {},
  );
  const pageKey = `${step}:${parcelIndex}`;
  const keyboard = useParcelKeyboard(pageKey, step === 2);
  // A strip belongs to the page that raised it; moving on leaves it behind.
  const strip = raised?.page === pageKey ? raised : null;
  const scrollY = useRef(0);
  // A field to focus once the page it lives on has rendered (Edit note on the review).
  const pendingFocus = useRef<ParcelControl | null>(null);
  useEffect(() => {
    if (!pendingFocus.current || step !== 2) return;
    const field = pendingFocus.current;
    pendingFocus.current = null;
    requestAnimationFrame(() => keyboard.focus(field));
  }, [step, pageKey, keyboard]);
  // Each COD parcel's funding group, so an unanswered one can be brought into view.
  const fundingGroups = useRef(new Map<number, ViewNode>());
  const [fundingChecked, setFundingChecked] = useState(false);
  function revealFunding(index: number) {
    const scroll = keyboard.scrollRef.current;
    const group = fundingGroups.current.get(index);
    if (!scroll || !group) return;
    scroll.getNativeScrollRef()?.measureInWindow((_x, top, _w, height) => {
      group.measureInWindow((_gx, y) => {
        if (height <= 0) return;
        const target = Math.max(0, scrollY.current + y - top - theme.space[4]);
        // No animation: the person is being shown a control they have to answer.
        scroll.scrollTo({ y: target, animated: false });
      });
    });
  }
  /**
   * A local validation problem, said right above the button that raised it: every action in this
   * wizard lives in the fixed footer, and a message at the top of the scroll region is one the
   * person pressing it never sees. `reveal` is Show me. Server results never come through here.
   */
  function fail(message: string, reveal?: () => void) {
    setStrip({ message, reveal, page: pageKey });
    AccessibilityInfo.announceForAccessibility(message);
  }
  const touchParcel = (field: ParcelControl) =>
    setParcelValidation((current) => ({
      ...current,
      [parcelIndex]: { ...current[parcelIndex], [field]: true },
    }));
  const submittingRef = useRef(false);
  const [revision, setRevision] = useState(0);
  const options = useQuery({
    networkMode: 'online',
    queryKey: ['booking-options', account],
    queryFn: bookingApi.options,
  });
  const store = useQuery({
    networkMode: 'online',
    queryKey: ['booking-store', storeId],
    queryFn: () => bookingApi.store(storeId),
  });
  // Step 2 asks the server whether this store can take this many parcels right now (its credits
  // and shelf space), so a short store is said here rather than at the review.
  const room = useQuery({
    networkMode: 'online',
    queryKey: ['booking-room', storeId, draft.parcels.length, draft.type],
    queryFn: () =>
      bookingApi.availability(storeId, {
        parcel_count: draft.parcels.length,
        booking_type: draft.type ?? undefined,
      }),
    enabled: step === 1,
    placeholderData: keepPreviousData,
  });
  const roomShort =
    step === 1 &&
    !room.isPlaceholderData &&
    !!room.data?.unavailable_reasons?.some(
      (reason) =>
        reason === 'parcel_credits_exhausted' || reason === 'capacity_full',
    );
  const create = useMutation({
    // Sent once under one idempotency key. An unknown result is never sent again from here:
    // `Recovery` looks the operation up and offers only the identical replay.
    mutationFn: (body: CreateBooking) =>
      mutateOnce(account, 'booking.create', (key) =>
        bookingApi.create(body, key),
      ),
    // Never paused for a connection: a paused financial mutation would send on its own when the
    // phone reconnects. Offline it fails at once and the shopper sees it.
    networkMode: 'always',
    retry: false,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ['bookings', account] }),
  });
  const submitting = create.isPending;
  const horizon = options.data?.scheduled_horizon_days ?? 30;
  const maxParcels = options.data?.maximum_parcels ?? 5;
  // Over the store's online-COD cap the server refuses the quote, so the booking is not valid yet.
  const codOverLimit = digitalCodOverLimit(draft, store.data?.cod_options);
  const valid =
    !!draft.type &&
    !!draft.method &&
    !codOverLimit &&
    draft.parcels.every((p) => !validateParcel(p, draft.type, horizon, true));
  const body =
    valid && options.data
      ? payload(draft, storeId, options.data.terms_version)
      : null;
  const quote = useQuery({
    networkMode: 'online',
    queryKey: ['booking-quote', account, storeId, body],
    queryFn: () => bookingApi.quote(storeId, body!),
    enabled: step === 4 && !!body,
    retry: false,
    staleTime: 0,
  });
  const fingerprint = JSON.stringify([
    body,
    options.data?.terms_text,
    quote.data?.payment_breakdown,
    quote.data?.deferred_reimbursement_estimates,
  ]);
  // Every draft edit clears the tick (`set`), so a tick that no longer matches means the server's
  // prices or policy moved underneath it: review-changed.
  const changed = !!ack && ack !== fingerprint && !quote.isFetching;
  useEffect(() => {
    saveDraft(account, storeId, draft);
  }, [account, storeId, draft]);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setAck('');
    form.reset({ ...form.getValues(), [key]: value });
    setError('');
    setStrip(null);
  };
  const setParcels = (parcels: ParcelDraft[]) => {
    set('parcels', parcels);
    // Locking to cash is a forced move rather than a substitution: it is the only method the
    // server accepts once the booking settles at the claim. Coming back the other way the answer
    // is re-asked, never swapped for another one.
    const settlesAtClaim = deferredCashFee({ ...draft, parcels });
    if (settlesAtClaim && draft.method !== 'cash') set('method', 'cash');
    else if (
      !settlesAtClaim &&
      draft.method === 'cash' &&
      draft.type === 'on_demand'
    )
      set('method', null);
  };
  const patchParcel = (index: number, changes: Partial<ParcelDraft>) =>
    setParcels(
      draft.parcels.map((p, i) => (i === index ? { ...p, ...changes } : p)),
    );
  const back = useCallback(() => {
    if (submittingRef.current) return;
    if (step === 2 || step === 3) Keyboard.dismiss();
    setError('');
    setFundingChecked(false);
    if (returnToReview) {
      setReturnToReview(false);
      setStep(4);
    } else if (step === 2 && parcelIndex > 0) setParcelIndex((i) => i - 1);
    else if (step > 0) setStep((s) => s - 1);
    else backOrReplace('/shopper/home');
  }, [returnToReview, step, parcelIndex]);
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          back();
          return true;
        },
      );
      return () => subscription.remove();
    }, [back]),
  );
  // `submitted` only rides along on a fresh submit. A recovered idempotent operation is a
  // reconciliation of an unknown result, not a new acceptance, so it must not open the celebration.
  const resolved = useCallback(
    (id: number, submitted = true) => {
      removeDraft(account, storeId);
      router.replace({
        pathname: '/shopper/bookings/[id]',
        params: submitted ? { id, submitted: '1' } : { id },
      });
    },
    [account, storeId],
  );
  function changeType(type: BookingType, then?: () => void) {
    // Switching away from Walk-In strands every cash choice, because the shopper will not be at the
    // store when acceptance opens the payment window.
    const cashDropped =
      type !== 'walk_in' &&
      (draft.method === 'cash' ||
        draft.parcels.some(
          (p) => p.funding === 'cash' || p.funding === 'mixed',
        ));
    const datesDropped =
      type !== 'pre_scheduled' &&
      draft.parcels.some((p) => !!(p.expectedFrom || p.expectedUntil));
    const deferredDropped =
      type !== 'on_demand' &&
      draft.parcels.some((p) => p.funding === 'deferred');
    const apply = () => {
      set('type', type);
      if (type !== 'walk_in' && draft.method === 'cash') set('method', null);
      set(
        'parcels',
        draft.parcels.map((p) => ({
          ...p,
          expectedFrom: type === 'pre_scheduled' ? p.expectedFrom : '',
          expectedUntil: type === 'pre_scheduled' ? p.expectedUntil : '',
          // A discarded funding choice is re-asked, never substituted with another one.
          funding:
            (type !== 'on_demand' && p.funding === 'deferred') ||
            (type !== 'walk_in' &&
              (p.funding === 'cash' || p.funding === 'mixed'))
              ? null
              : p.funding,
        })),
      );
      then?.();
    };
    const cleared = [
      cashDropped && 'your cash choices',
      datesDropped && 'the arrival dates',
      deferredDropped && 'your Deferred COD choices',
    ].filter(Boolean) as string[];
    if (cleared.length === 0) {
      apply();
      return;
    }
    const to = bookingLabels[type];
    const list =
      cleared.length === 1
        ? cleared[0]!
        : `${cleared.slice(0, -1).join(', ')} and ${cleared[cleared.length - 1]}`;
    decide({
      title: copy('Change to {{type}}?', { type: to }),
      message: copy(
        '{{type}} can’t keep {{list}}, so they’re cleared and you pick again. Everything else on your parcels stays.',
        { type: to, list },
      ),
      icon: ArrowsLeftRight,
      // Nothing is lost that cannot be picked again, so the confirm is not a red action.
      tone: 'neutral',
      confirmLabel: copy('Change to {{type}}', { type: to }),
      cancelLabel: draft.type
        ? copy('Keep {{type}}', { type: bookingLabels[draft.type] })
        : 'Keep it',
      onConfirm: apply,
    });
  }
  function changeCount(count: number) {
    if (count < 1 || count > maxParcels) return;
    setParcels(
      Array.from(
        { length: count },
        (_, i) => draft.parcels[i] ?? emptyParcel(),
      ),
    );
    setParcelValidation((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([index]) => Number(index) < count),
      ),
    );
    setParcelIndex((i) => Math.min(i, count - 1));
  }
  function copyPrevious() {
    const previous = draft.parcels[parcelIndex - 1];
    if (!previous) return;
    patchParcel(parcelIndex, {
      category: previous.category,
      size: previous.size,
      isCod: previous.isCod,
    });
  }
  function next() {
    if (step === 0 && !draft.type) return;
    if (step === 2) {
      const problems = visibleParcelErrors(draft, parcelIndex, horizon, {
        attempted: true,
      });
      setParcelValidation((current) => ({
        ...current,
        [parcelIndex]: { ...current[parcelIndex], attempted: true },
      }));
      const missing = fieldOrder.filter((field) => problems[field]);
      if (missing.length) {
        Keyboard.dismiss();
        fail(
          copy(
            missing.length === 1
              ? 'Parcel {{n}}: {{count}} answer missing'
              : 'Parcel {{n}}: {{count}} answers missing',
            { n: parcelIndex + 1, count: missing.length },
          ),
          () => keyboard.focus(missing[0]!),
        );
        return;
      }
      Keyboard.dismiss();
      if (!returnToReview && parcelIndex < draft.parcels.length - 1) {
        setParcelIndex((i) => i + 1);
        return;
      }
    }
    if (step === 3) {
      // A funding choice the store no longer offers (restored from an earlier draft) has no radio
      // drawn, so it could neither be seen nor changed. Clear it and ask again.
      const stale = draft.parcels.findIndex(
        (p) =>
          p.isCod &&
          !!p.funding &&
          !offersFunding(p.funding, draft, methods, cod, deferredEligible),
      );
      if (stale >= 0) {
        patchParcel(stale, { funding: null });
        setFundingChecked(true);
        fail(
          `This store no longer offers that for parcel ${stale + 1}. Choose who pays the courier again.`,
          () => revealFunding(stale),
        );
        return;
      }
      if (methods.length === 0) {
        fail(CASH_ONLY_STORE);
        return;
      }
      // The fee is cash once every COD parcel is Deferred, so a store that does not take cash has
      // no way to settle this booking. Stop here rather than letting creation fail at the server.
      if (cashAtClaim && !methods.includes('cash')) {
        fail(CASH_UNSUPPORTED);
        return;
      }
      if (!draft.method && !cashAtClaim) {
        fail('Choose how you’ll pay the service fee.');
        return;
      }
      if (draft.parcels.some((p) => p.isCod) && !fundingAvailable) {
        fail(
          'This store cannot fund a COD parcel for this booking type. Change to Walk-In, or pick another store.',
        );
        return;
      }
      const unanswered = draft.parcels.findIndex((p) => p.isCod && !p.funding);
      if (unanswered >= 0) {
        setFundingChecked(true);
        fail(`Choose who pays the courier for parcel ${unanswered + 1}.`, () =>
          revealFunding(unanswered),
        );
        return;
      }
      const problem = draft.parcels
        .map((p) => validateParcel(p, draft.type, horizon, true))
        .find(Boolean);
      if (problem) {
        fail(problem);
        return;
      }
      const overLimit = digitalCodOverLimit(draft, cod);
      if (overLimit) {
        fail(overLimit.message, () => revealFunding(overLimit.first));
        return;
      }
      Keyboard.dismiss();
    }
    setError('');
    if (returnToReview) {
      setReturnToReview(false);
      setStep(4);
    } else setStep((s) => s + 1);
  }
  const edit = (target: number, index = parcelIndex) => {
    setReturnToReview(true);
    setParcelIndex(index);
    setStep(target);
    setError('');
    setFundingChecked(false);
  };
  function removeParcel(index: number) {
    const p = draft.parcels[index]!;
    decide({
      title: copy('Remove parcel {{n}}?', { n: index + 1 }),
      message: 'Its details are lost and the price board updates.',
      record: copy('Parcel {{n}}: {{size}}{{cod}}', {
        n: index + 1,
        size: p.size === 'medium' ? 'Medium' : 'Small',
        cod: p.isCod ? `, COD ₱${p.codAmount}` : '',
      }),
      icon: Trash,
      confirmLabel: copy('Remove parcel {{n}}', { n: index + 1 }),
      cancelLabel: 'Keep it',
      onConfirm: () => {
        setParcels(draft.parcels.filter((_, i) => i !== index));
        setParcelValidation((current) =>
          Object.fromEntries(
            Object.entries(current)
              .filter(([key]) => Number(key) !== index)
              .map(([key, value]) => [
                Number(key) > index ? Number(key) - 1 : Number(key),
                value,
              ]),
          ),
        );
        setParcelIndex(0);
      },
    });
  }
  async function submit() {
    if (
      submittingRef.current ||
      !body ||
      ack !== fingerprint ||
      !quote.data?.is_available
    )
      return;
    submittingRef.current = true;
    setError('');
    try {
      const latestOptions = await bookingApi.options();
      if (
        latestOptions.terms_version !== body.terms_version ||
        latestOptions.terms_text !== options.data?.terms_text
      ) {
        await options.refetch();
        setAck('');
        throw new Error(
          'The booking policy changed. Read it, then tick the box again.',
        );
      }
      const latest = await quote.refetch();
      if (latest.error || !latest.data)
        throw (
          latest.error ??
          new Error('Prices are unavailable. Try again before sending.')
        );
      if (!latest.data.is_available)
        throw new Error(
          unavailableCopy(latest.data.unavailable_reasons).join(' '),
        );
      // Moved prices leave the old tick in place, so the page reads them as review-changed and
      // asks for the tick again under the new board. Nothing is sent.
      if (
        JSON.stringify([
          latest.data.payment_breakdown,
          latest.data.deferred_reimbursement_estimates,
        ]) !==
        JSON.stringify([
          quote.data.payment_breakdown,
          quote.data.deferred_reimbursement_estimates,
        ])
      )
        return;
      const booking = await create.mutateAsync(
        JSON.parse(JSON.stringify(body)) as typeof body,
      );
      resolved(booking.id);
    } catch (e) {
      if (e instanceof BookingApiError && Object.keys(e.fields).length)
        setError(
          Object.entries(e.fields)
            .map(
              ([field, messages]) =>
                `${fieldName(field)}: ${messages.map(plainMessage).join(' ')}`,
            )
            .join('\n'),
        );
      else setError((e as Error).message);
    } finally {
      submittingRef.current = false;
      setRevision((r) => r + 1);
    }
  }
  // Couriers promise a window of days, not an hour, so each end is one date-only dialog.
  async function pickDate(index: number, end: 'from' | 'until') {
    try {
      const DateTimePickerAndroid = await loadBookingDateTimePicker();
      const parcel = draft.parcels[index]!;
      const today = manilaToday();
      const latest = addDays(today, horizon);
      const earliest =
        end === 'until' && parcel.expectedFrom ? parcel.expectedFrom : today;
      const ceiling =
        end === 'until' && parcel.expectedFrom
          ? [
              latest,
              addDays(parcel.expectedFrom, expectedWindowMaxDays),
            ].sort()[0]!
          : latest;
      const current =
        end === 'from' ? parcel.expectedFrom : parcel.expectedUntil;
      const noon = (date: string) => new Date(`${date}T12:00:00+08:00`);
      DateTimePickerAndroid.open({
        value: noon(current || earliest),
        mode: 'date',
        timeZoneName: 'Asia/Manila',
        minimumDate: noon(earliest),
        maximumDate: noon(ceiling),
        onError: (error) => setError(error.message),
        onValueChange: (_event, date) => {
          const picked = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Manila',
          }).format(date);
          if (end === 'until') patchParcel(index, { expectedUntil: picked });
          else
            patchParcel(index, {
              expectedFrom: picked,
              // A window that no longer contains its own end is asked again, not guessed.
              ...(parcel.expectedUntil &&
              (daysBetween(picked, parcel.expectedUntil) < 0 ||
                daysBetween(picked, parcel.expectedUntil) >
                  expectedWindowMaxDays)
                ? { expectedUntil: '' }
                : {}),
            });
        },
      });
    } catch (error) {
      setError((error as Error).message);
    }
  }
  const p = draft.parcels[parcelIndex];
  // On-Demand is requested while the shopper is already away from home, so cash cannot reach the
  // counter before the payment deadline. Unless every COD parcel is Deferred: then the fee is
  // handed over at the claim, and cash is the only method the server will take.
  const cashAtClaim = deferredCashFee(draft);
  const methods = (store.data?.payment_methods ?? [])
    .filter(isMethod)
    .filter((m) => draft.type === 'walk_in' || cashAtClaim || m !== 'cash');
  const cod = store.data?.cod_options;
  const deferredEligible = options.data?.deferred_cod_eligible ?? false;
  const fundingAvailable = hasCodFunding(draft, methods, cod, deferredEligible);
  const loading = options.isPending || store.isPending;
  const failed = !!(options.error || store.error);
  const storeName = store.data?.name ?? copy('This store');
  const sub =
    failed && !store.data
      ? copy('Couldn’t load')
      : step === 2
        ? copy('Step 3 of 5 · Parcel {{n}} of {{total}}', {
            n: parcelIndex + 1,
            total: draft.parcels.length,
          })
        : copy('Step {{n}} of 5 · {{name}}', {
            n: step + 1,
            name: stepNames[step]!,
          });
  // The line: a box per parcel, in the state this step can prove from the draft.
  const boxes: BoxState[] =
    step === 0
      ? draft.type
        ? ['blank']
        : []
      : step === 1
        ? draft.parcels.map(() => 'blank')
        : draft.parcels.map((parcel, i) => {
            const done = !validateParcel(parcel, draft.type, horizon);
            if (step === 2 && i === parcelIndex)
              return parcelValidation[i]?.attempted && !done
                ? 'error'
                : 'current';
            return done ? 'done' : step === 2 ? 'blank' : 'error';
          });
  const jump =
    step === 2
      ? (i: number) => {
          Keyboard.dismiss();
          setParcelIndex(i);
        }
      : step >= 3
        ? (i: number) => edit(2, i)
        : undefined;
  const sendReason = !online
    ? 'You’re offline. Reconnect to send.'
    : quote.error
      ? 'Sending turns on once the prices load.'
      : codOverLimit
        ? codOverLimit.message
        : !valid
          ? 'Finish every parcel and payment choice to send.'
          : !quote.data || quote.isFetching
            ? 'Waiting for the updated prices.'
            : !quote.data.is_available
              ? 'This store can’t take the booking as it is.'
              : ack !== fingerprint
                ? 'Tick the policy box to send.'
                : '';
  const cashOnlyRemote =
    step === 3 && !cashAtClaim && methods.length === 0 && !!store.data;
  const footer = loading ? (
    <AppButton label="Continue" disabled onPress={() => {}} />
  ) : failed ? undefined : step === 0 ? (
    draft.type ? (
      <AppButton
        label={copy('Continue with {{type}}', {
          type: bookingLabels[draft.type],
        })}
        arrow
        onPress={next}
      />
    ) : (
      <View className="gap-2">
        <Reason>Choose one to continue.</Reason>
        <AppButton label="Continue" disabled onPress={next} />
      </View>
    )
  ) : step === 1 ? (
    <View className="gap-2">
      {roomShort ? (
        <Reason>
          {draft.parcels.length === 1
            ? 'This store can’t take a booking right now.'
            : 'Lower the number of parcels to continue.'}
        </Reason>
      ) : null}
      <AppButton
        label={copy(
          draft.parcels.length === 1
            ? 'Continue with {{count}} parcel'
            : 'Continue with {{count}} parcels',
          {
            count: draft.parcels.length,
          },
        )}
        arrow
        disabled={roomShort}
        onPress={next}
      />
    </View>
  ) : step === 2 ? (
    <View className="gap-2" collapsable={false}>
      {strip ? <FixStrip strip={strip} /> : null}
      <AppButton
        label={
          returnToReview
            ? 'Save and go back to your parcels'
            : parcelIndex < draft.parcels.length - 1
              ? copy('Save and go to parcel {{n}}', { n: parcelIndex + 2 })
              : 'Continue to how you’ll pay'
        }
        arrow
        onPress={next}
      />
    </View>
  ) : step === 3 ? (
    <View className="gap-2">
      {strip ? <FixStrip strip={strip} /> : null}
      {cashOnlyRemote && draft.type ? (
        <Reason>
          {copy('This store can’t take a {{type}} booking.', {
            type: bookingLabels[draft.type],
          })}
        </Reason>
      ) : null}
      <AppButton
        label={
          returnToReview
            ? 'Save and go back to your parcels'
            : 'Review my booking'
        }
        arrow
        disabled={cashOnlyRemote}
        onPress={next}
      />
    </View>
  ) : (
    <View className="gap-2">
      {sendReason && !submitting ? <Reason>{sendReason}</Reason> : null}
      <AppButton
        label={submitting ? 'Sending to the store…' : 'Confirm booking'}
        icon={submitting ? undefined : CheckCircle}
        loading={submitting}
        disabled={!!sendReason}
        onPress={() => void submit()}
      />
    </View>
  );
  const inlineFooter = !loading && step >= 2;
  const nextField = (
    <AppButton
      label="Next field"
      variant="ghost"
      onPress={() => keyboard.nextInput('codAmount')}
    />
  );
  return (
    <BookingPage
      title={
        step === 2
          ? copy('Parcel {{n}}', { n: parcelIndex + 1 })
          : stepNames[step]!
      }
      pageKey={pageKey}
      busy={submitting}
      onBack={back}
      scrollRef={keyboard.scrollRef}
      signTone={loading ? 'skeleton' : failed && !store.data ? 'blank' : 'sign'}
      sign={
        <>
          <BookingSign
            variant={
              loading ? 'skeleton' : failed && !store.data ? 'blank' : 'sign'
            }
            title={storeName}
            sub={sub}
            onBack={back}
            storeId={storeId}
            hasPhoto={store.data?.has_photo}
          />
          <ParcelLine
            type={loading ? null : draft.type}
            boxes={loading ? [] : boxes}
            hint={
              loading
                ? copy('Loading the store…')
                : step === 0 && !draft.type
                  ? copy('Your parcels will show here')
                  : undefined
            }
            onJump={jump}
            height={step === 0 ? theme.space[16] + theme.space[6] : undefined}
          />
        </>
      }
      onScroll={(event) => {
        scrollY.current = event.nativeEvent.contentOffset.y;
        keyboard.onScroll?.(event);
      }}
      onScrollLayout={() => {
        if (step === 2) keyboard.reveal();
      }}
      onContentSizeChange={() => {
        if (step === 2) keyboard.reveal();
      }}
      // Steps 3 to 5 end the page with their action instead of pinning it: the shopper reads the
      // whole parcel, payment or line before going on. Only "Next field" stays over the keyboard.
      footer={
        inlineFooter
          ? keyboard.showAmountNext && step === 2
            ? nextField
            : undefined
          : footer
      }
    >
      <Recovery
        account={account}
        revision={revision}
        onResolved={(id) => resolved(id, false)}
      />
      {!online ? (
        <BoardNotice
          tone="warn"
          title="You’re offline"
          body="Your answers are kept. Reconnect to load the store’s prices and send."
        />
      ) : null}
      {loading && online ? <Notice>Loading booking options…</Notice> : null}
      {failed ? (
        <BoardNotice
          tone="danger"
          title="We couldn’t load this store’s booking options"
          body="Check your connection and try again."
        >
          <AppButton
            label="Reload booking options"
            onPress={() => {
              void options.refetch();
              void store.refetch();
            }}
          />
        </BoardNotice>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
      {step === 0 && !loading && !failed ? (
        <BookingTypeStep
          selected={draft.type}
          // The note needs the store to offer Deferred COD, not just the shopper to qualify.
          deferredCodEligible={deferredEligible && !!cod?.deferred_cod_enabled}
          responseMinutes={options.data?.on_demand_response_minutes ?? 10}
          onSelect={(type) => changeType(type)}
        />
      ) : null}
      {step === 1 && store.data ? (
        <ParcelCountStep
          count={draft.parcels.length}
          max={maxParcels}
          storeName={store.data.name}
          smallFee={store.data.small_parcel_fee}
          mediumFee={store.data.medium_parcel_fee}
          short={roomShort}
          onCountChange={changeCount}
        />
      ) : null}
      {step === 2 && p && (
        <ParcelDetailsStep
          draft={draft}
          index={parcelIndex}
          horizon={horizon}
          validation={parcelValidation}
          keyboard={keyboard}
          fees={{
            small: store.data?.small_parcel_fee,
            medium: store.data?.medium_parcel_fee,
          }}
          cod={cod}
          onTouch={touchParcel}
          onPatch={(changes) => patchParcel(parcelIndex, changes)}
          onCopyPrevious={copyPrevious}
          onNotes={(notes) => set('notes', notes)}
          onPickDate={(end) => void pickDate(parcelIndex, end)}
          onApplySchedule={() =>
            set(
              'parcels',
              draft.parcels.map((other) => ({
                ...other,
                expectedFrom: p.expectedFrom,
                expectedUntil: p.expectedUntil,
              })),
            )
          }
        />
      )}
      {step === 3 && (
        <PaymentChoicesStep
          draft={draft}
          methods={methods}
          cod={cod}
          deferredCodEligible={deferredEligible}
          onMethod={(method) => set('method', method)}
          onPatch={patchParcel}
          onChangeToWalkIn={() => changeType('walk_in', () => setStep(0))}
          showUnanswered={fundingChecked}
          onRegisterFunding={(index, node) => {
            if (node) fundingGroups.current.set(index, node);
            else fundingGroups.current.delete(index);
          }}
        />
      )}
      {step === 4 && (
        <ReviewBookingStep
          draft={draft}
          storeName={storeName}
          quote={quote.data}
          valid={valid}
          refreshing={quote.isFetching}
          quoteError={quote.error?.message}
          // A 4xx is the server refusing this booking as it stands (a business rule), not a lost
          // connection: say its reason and send the shopper to change it, not to retry.
          quoteRejected={
            quote.error instanceof BookingApiError &&
            quote.error.status >= 400 &&
            quote.error.status < 500
          }
          codLimit={codOverLimit?.message}
          changed={changed}
          submitting={submitting}
          terms={options.data?.terms_text}
          acknowledged={ack === fingerprint && !!ack}
          acknowledgementDisabled={
            !quote.data?.is_available ||
            quote.isFetching ||
            !!quote.error ||
            submitting
          }
          onAcknowledgement={(checked) => setAck(checked ? fingerprint : '')}
          onEditPayment={() => edit(3)}
          onEditParcel={(index) => edit(2, index)}
          onRemoveParcel={removeParcel}
          onAddParcel={() => {
            setParcels([...draft.parcels, emptyParcel()]);
            edit(2, draft.parcels.length);
          }}
          onEditNote={() => {
            pendingFocus.current = 'notes';
            edit(2, draft.parcels.length - 1);
          }}
          onRefreshQuote={() => void quote.refetch()}
        />
      )}
      {inlineFooter && footer ? <View className="pt-2">{footer}</View> : null}
    </BookingPage>
  );
}
