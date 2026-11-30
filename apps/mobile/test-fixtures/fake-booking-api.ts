import { fixtureStores as demoStores } from './stores';
import type {
  Booking,
  BookingOptions,
  CreateBooking,
  Payment,
  Quote,
  Store,
} from '@/features/booking/booking-api';
import { activationDue, cents, decimal } from '@/features/booking/draft';

// Test-only: an in-memory stand-in for the booking API, so router suites can walk the wizard to a
// confirmation without a server. The app itself ships no fake stores or bookings. Negative IDs
// keep its records apart from any live-shaped mock in the same suite.
export const isDemoId = (id: number) => id < 0;
// What a store charges for fronting its own cash on a Deferred-COD parcel. Live stores set their
// own rate; the simulator picks one so the premium is visible while checking the flow.
const DEMO_PREMIUM_RATE = '3.00';
export const demoMutate: typeof import('@/features/booking/recovery').mutateOnce =
  async (_account, _scope, send) => {
    guard();
    return send('ui-demo');
  };
export const demoStoreId = (slug: string) =>
  -(demoStores.findIndex((s) => s.id === slug) + 1);
const bookings = new Map<number, Booking>();
const payments = new Map<number, Payment[]>();
let nextId = -1000;
function guard() {
  if (!__DEV__)
    throw new Error('This booking is unavailable. Return to the store map.');
}
function store(id: number): Store {
  guard();
  const sample = demoStores[-id - 1];
  if (!sample) throw new Error('This store is unavailable. Return to the map.');
  const barangay =
    sample.address.match(/Brgy\.\s*([^,]+)/i)?.[1]?.trim() ?? 'Quezon City';
  return {
    id,
    name: sample.name,
    address: sample.address,
    barangay,
    city: 'Quezon City',
    latitude: sample.coordinate[1],
    longitude: sample.coordinate[0],
    description: null,
    distance_km: null,
    // The sample's fee is its small-parcel price; demo medium parcels cost 10.00 more, as in
    // the pricing model's worked examples (small 25.00, medium 35.00).
    small_parcel_fee: sample.fee.toFixed(2),
    medium_parcel_fee: (sample.fee + 10).toFixed(2),
    payment_methods: ['cash', 'gcash', 'maya'],
    ratings: { average: sample.rating, count: sample.reviews },
    has_photo: false,
    is_bookable: true,
    unavailable_reasons: [],
    booking_types: ['walk_in', 'pre_scheduled', 'on_demand'],
    cod_options: {
      digital_prefunding_enabled: true,
      supported_digital_providers: ['gcash', 'maya'],
      effective_conversion_rate: '2.00',
      max_digital_cod_amount: '100000.00',
      mixed_funding_enabled: true,
      deferred_cod_enabled: true,
      max_deferred_cod_amount: '1500.00',
      deferred_cod_premium_rate: DEMO_PREMIUM_RATE,
    },
  };
}
function detail(id: number): Booking {
  guard();
  const value = bookings.get(id);
  if (!value)
    throw new Error(
      'This booking is no longer available. Return to the store map.',
    );
  return JSON.parse(JSON.stringify(value)) as Booking;
}
function estimate(id: number, body: CreateBooking): Quote {
  const sample = store(id);
  // Stands in for the server's pricing: every parcel pays its store's full fee for its size.
  const line_items = body.parcels.map((p, i) => ({
    parcel_index: i,
    size_category: p.size_category,
    allocated_fee:
      p.size_category === 'medium'
        ? sample.medium_parcel_fee!
        : sample.small_parcel_fee!,
  }));
  const fee = line_items.reduce((sum, p) => sum + cents(p.allocated_fee), 0);
  const parcels = body.parcels.map((p, i) => {
    const principal = p.is_cod ? cents(p.cod_amount ?? 0) : 0;
    const due = p.deferred_cod_requested ? 0 : principal;
    const digital =
      p.cod_funding?.mode === 'digital'
        ? due
        : p.cod_funding?.mode === 'mixed'
          ? cents(p.cod_funding.digital_cod_amount ?? 0)
          : 0;
    const conversion = Math.round(digital * 0.02);
    return {
      parcel_index: i,
      cod_amount: decimal(principal),
      cod_funding_mode: p.deferred_cod_requested
        ? 'deferred'
        : (p.cod_funding?.mode ?? 'cash'),
      digital_payment_provider: digital
        ? (p.cod_funding?.digital_payment_provider ?? 'gcash')
        : null,
      digital_cod_amount: decimal(digital),
      cash_cod_amount: decimal(due - digital),
      cod_conversion_rate: '2.00',
      cod_conversion_fee: decimal(conversion),
      digital_expected_total: decimal(digital + conversion),
      cash_expected_total: decimal(due - digital),
      total_expected_amount: decimal(due + conversion),
    };
  });
  const sum = (
    key:
      | 'cod_amount'
      | 'digital_cod_amount'
      | 'cash_cod_amount'
      | 'cod_conversion_fee'
      | 'digital_expected_total'
      | 'cash_expected_total'
      | 'total_expected_amount',
  ) => decimal(parcels.reduce((n, p) => n + cents(p[key]), 0));
  const codTotals = {
    cod_amount: sum('cod_amount'),
    digital_cod_amount: sum('digital_cod_amount'),
    cash_cod_amount: sum('cash_cod_amount'),
    cod_conversion_fee: sum('cod_conversion_fee'),
    digital_expected_total: sum('digital_expected_total'),
    cash_expected_total: sum('cash_expected_total'),
    total_expected_amount: sum('total_expected_amount'),
  };
  const service_fee = {
    combined_service_fee: decimal(fee),
    line_items,
  };
  // The premium prices the store fronting its own cash, so it rides on both methods; the
  // conversion fee prices wallet liquidity, so it rides on the digital one only.
  const reimbursement = (principal: string, digital: boolean) => {
    const conversion = digital ? Math.round(cents(principal) * 0.02) : 0;
    const premium = Math.round(
      cents(principal) * (Number(DEMO_PREMIUM_RATE) / 100),
    );
    return {
      currency: 'PHP' as const,
      principal_amount: principal,
      conversion_enabled: digital,
      conversion_rate: digital ? '2.00' : '0.00',
      conversion_fee: decimal(conversion),
      premium_rate: DEMO_PREMIUM_RATE,
      premium_fee: decimal(premium),
      total_due: decimal(cents(principal) + conversion + premium),
    };
  };
  // The generated quote currently types is_available as string; runtime uses boolean.
  return {
    ...service_fee,
    service_fee_payment_method: body.service_fee_payment_method,
    payment_breakdown: {
      service_fee,
      cod: { parcels, totals: codTotals },
      totals: {
        service_fee: decimal(fee),
        cod_amount: codTotals.cod_amount,
        cod_conversion_fee: codTotals.cod_conversion_fee,
        digital_due: decimal(
          cents(codTotals.digital_expected_total) +
            (body.service_fee_payment_method === 'cash' ? 0 : fee),
        ),
        cash_due: decimal(
          cents(codTotals.cash_expected_total) +
            (body.service_fee_payment_method === 'cash' ? fee : 0),
        ),
        grand_total: decimal(fee + cents(codTotals.total_expected_amount)),
      },
    },
    capacity: {
      required: body.parcels.length,
      available: 10,
      is_available: true,
    },
    credits: {
      required: body.parcels.length,
      available: 100,
      is_available: true,
    },
    is_available: true,
    unavailable_reasons: [],
    deferred_reimbursement_estimates: body.parcels.flatMap((p, i) =>
      p.deferred_cod_requested
        ? [
            {
              parcel_index: i,
              principal_amount: parcels[i]!.cod_amount,
              cash: reimbursement(parcels[i]!.cod_amount, false),
              // Null exactly as the server leaves it: a claim-settled booking is repaid in cash
              // only, so pricing a digital total would advertise a method it would refuse.
              digital: settlesAtClaim(
                body.booking_type,
                body.service_fee_payment_method,
              )
                ? null
                : reimbursement(parcels[i]!.cod_amount, true),
            },
          ]
        : [],
    ),
  } as unknown as Quote;
}
export function setDemoBookingStatus(
  id: number,
  status: 'payment_required' | 'active' | 'declined',
) {
  const b = detail(id);
  // ActivateBookingIfReady runs inside acceptance and activates when every activation obligation is
  // satisfied — vacuously true for a claim-settled booking, which has none. The shopper never sees
  // payment_required, so the simulator must not park them there either.
  if (
    status === 'payment_required' &&
    !(b.payment_obligations ?? []).some(
      (o) => o.direction === 'inbound' && o.due_stage === 'activation',
    )
  ) {
    b.accepted_at = new Date().toISOString();
    b.payment_due_at = null;
    status = 'active';
  }
  b.status = status;
  if (status === 'declined') {
    // DeclineBookingRequest requires a reason, and DeclineBooking stamps the time: a real decline
    // always carries both, so the demo one does too.
    b.declined_at = new Date().toISOString();
    b.decision_reason =
      'The store is full for today. Please try another store.';
  }
  if (status === 'payment_required') {
    // BookingResource gates `submit_payment` on a non-cash obligation that is still short, so an
    // all-cash booking hands the shopper nothing to submit: the owner's cash confirmation is the
    // only thing that can activate it. Offering the receipt flow here was the client's cue to
    // render a wallet the booking never owed.
    const digital = (b.payment_obligations ?? []).some(
      (o) =>
        o.direction === 'inbound' &&
        o.due_stage === 'activation' &&
        o.payment_method !== 'cash' &&
        !o.is_satisfied,
    );
    b.allowed_actions = digital ? ['submit_payment', 'cancel'] : ['cancel'];
    b.payment_status = digital ? 'pending' : 'cash_due';
    b.accepted_at = new Date().toISOString();
    b.payment_due_at = new Date(Date.now() + 1800000).toISOString();
  } else {
    b.allowed_actions = [];
  }
  if (status === 'active') {
    b.activated_at = new Date().toISOString();
    b.payment_status = 'confirmed';
    b.payment_review_paused_at = null;
    b.payment_obligations?.forEach((o) => {
      o.outstanding_amount = '0.00';
      o.allocated_amount = o.amount;
      o.is_satisfied = true;
    });
    payments.get(id)?.forEach((p) => {
      p.status = 'confirmed';
      p.verified_at = new Date().toISOString();
    });
  }
  bookings.set(id, b);
}
/**
 * The other half of payment review, mirroring the backend's RejectServiceFeePayment: the submitted
 * attempt is rejected and the shopper gets one correction window.
 *
 * ponytail: the real action cancels the booking on a *second* rejection. Not modelled — this exists
 * to make the correction window visible, and the simulator reaches terminal states by declining.
 */
export function rejectDemoPayment(id: number, reason: string) {
  const b = detail(id);
  // Unlike detail(), paymentPage hands out the stored objects themselves, so this mutates in place.
  const latest = [...(payments.get(id) ?? [])]
    .reverse()
    .find((p) => p.status === 'submitted');
  if (!latest) return;
  latest.status = 'rejected';
  latest.rejection_reason = reason;
  latest.rejected_at = new Date().toISOString();
  b.payment_review_paused_at = null;
  b.payment_correction_due_at = new Date(Date.now() + 900000).toISOString();
  bookings.set(id, b);
}
// The photo the store owner takes on receipt. The simulator picks a device file, so its URI lives
// beside the booking rather than inside it: the generated Booking shape has no field for a local
// file, and adding one would put a client-only value into a server-shaped record.
const receiptPhotos = new Map<string, string>();
// One generation counter per parcel, mirroring ClaimCredential.generation: regenerating bumps it
// and the older code stops verifying. Kept beside the booking rather than inside it for the same
// reason the photos are — the server-shaped record has no field for it.
const claimGenerations = new Map<string, number>();
export const demoReceiptPhoto = (booking: number, parcel: number) =>
  receiptPhotos.get(`${booking}:${parcel}`);

/** Counts the server derives from the parcels themselves, so the demo cannot disagree with them. */
function summarise(b: Booking) {
  const parcels = b.parcels ?? [];
  const of = (status: string) =>
    parcels.filter((p) => p.status === status).length;
  b.parcel_summary = {
    total: parcels.length,
    pending: of('pending'),
    received: of('received'),
    claimed: of('claimed'),
    expired: of('expired'),
  };
}

/**
 * The store-owner side of ReceiveParcel: the parcel is in the store's custody and the photo is
 * what proves it. The real action also writes a custody event and notifies; neither is modelled.
 */
export function receiveDemoParcel(id: number, parcel: number, uri: string) {
  const b = detail(id);
  const target = b.parcels?.find((p) => p.id === parcel);
  if (!target) return;
  target.status = 'received';
  target.received_at = new Date().toISOString();
  target.receipt_photo_available = true;
  receiptPhotos.set(`${id}:${parcel}`, uri);
  summarise(b);
  bookings.set(id, b);
}

/**
 * The booking's own ending, mirroring CompleteClaimVerification::finishIfTerminal: once every
 * parcel is terminal the booking completes if any one of them was claimed, and expires if none
 * was. Without it the last claim left the booking `active` for good — the rail's final node and
 * the status header both read from `completed_at`, and nothing ever set it.
 */
function finishIfTerminal(b: Booking) {
  const parcels = b.parcels ?? [];
  if (!parcels.length) return;
  if (parcels.some((p) => p.status !== 'claimed' && p.status !== 'expired'))
    return;
  const now = new Date().toISOString();
  const claimed = parcels.some((p) => p.status === 'claimed');
  b.status = claimed ? 'completed' : 'expired';
  if (claimed) b.completed_at = now;
  else b.expired_at = now;
  b.allowed_actions = [];
}

/** The other half of custody: the parcel leaves with its claimant. */
export function claimDemoParcel(id: number, parcel: number) {
  const b = detail(id);
  const target = b.parcels?.find((p) => p.id === parcel);
  if (!target || target.status !== 'received') return;
  target.status = 'claimed';
  target.claimed_at = new Date().toISOString();
  summarise(b);
  finishIfTerminal(b);
  bookings.set(id, b);
}

/**
 * Whether the booking settles entirely in cash at the counter. Mirrors `Booking::settlesAtClaim()`:
 * On-Demand plus a cash service fee, which the server only ever accepts when every COD parcel is
 * Deferred.
 */
function settlesAtClaim(bookingType: string, feeMethod: string): boolean {
  return bookingType === 'on_demand' && feeMethod === 'cash';
}

/**
 * The activation obligation matrix, shaped as `CreateActivationObligations` builds it server-side:
 * one service fee on its own unsplit method, then per COD parcel a cash principal, a digital
 * principal and the conversion fee on that digital portion. Zero rows are skipped exactly as they
 * are on the backend, so a fully-cash booking yields the same two rows Laravel yields.
 *
 * It used to be one lumped `service_fee` row per method, which priced a cash COD parcel's
 * principal as a service fee and left the payment screen with nothing truthful to break down.
 */
function activationObligations(
  quote: Quote,
  feeMethod: string,
  bookingType: string,
) {
  // A claim-settled booking owes its service fee at the counter, not before activation, so it is
  // simply not in this matrix — which is what leaves the matrix empty and activates on acceptance.
  const rows = settlesAtClaim(bookingType, feeMethod)
    ? []
    : [
        {
          type: 'service_fee',
          parcel_id: null as number | null,
          payment_method: feeMethod,
          amount: cents(quote.combined_service_fee),
        },
      ];
  quote.payment_breakdown.cod.parcels.forEach((p, i) => {
    const provider = p.digital_payment_provider;
    rows.push({
      type: 'cod_principal',
      parcel_id: i + 1,
      payment_method: 'cash',
      amount: cents(p.cash_cod_amount),
    });
    // A deferred parcel funds nothing at activation, so both of these are zero and drop out.
    if (provider) {
      rows.push({
        type: 'cod_principal',
        parcel_id: i + 1,
        payment_method: provider,
        amount: cents(p.digital_cod_amount),
      });
      rows.push({
        type: 'cod_conversion_fee',
        parcel_id: i + 1,
        payment_method: provider,
        amount: cents(p.cod_conversion_fee),
      });
    }
  });
  return rows
    .filter((r) => r.amount > 0)
    .map((r, i) => ({
      id: i + 1,
      parcel_id: r.parcel_id,
      payment_adjustment_id: null,
      courier_settlement_id: null,
      type: r.type,
      direction: 'inbound',
      due_stage: 'activation',
      payment_method: r.payment_method,
      amount: decimal(r.amount),
      currency: 'PHP',
      allocated_amount: '0.00',
      outstanding_amount: decimal(r.amount),
      is_satisfied: false,
    }));
}

export const demoBookingApi = {
  options: async (): Promise<BookingOptions> => {
    guard();
    return {
      terms_version: 'ui-demo-v1',
      terms_text:
        'Review the estimated charges and booking policy before submitting. Payment is collected only after the store accepts the request.',
      currency: 'PHP',
      timezone: 'Asia/Manila',
      maximum_parcels: 5,
      scheduled_horizon_days: 30,
      deferred_cod_eligible: true,
      walk_in_reservation_hours: 24,
      pre_scheduled_reservation_hours: 24,
      on_demand_reservation_hours: 24,
      on_demand_response_minutes: 15,
      booking_qr_ttl_hours: 24,
      payment_due_minutes: 30,
      payment_correction_minutes: 15,
    };
  },
  store: async (id: number) => store(id),
  quote: async (id: number, body: CreateBooking) => estimate(id, body),
  create: async (body: CreateBooking, _key?: string): Promise<Booking> => {
    const sample = store(body.store_id);
    const quote = estimate(body.store_id, body);
    const id = nextId--;
    const now = new Date().toISOString();
    const claimSettled = settlesAtClaim(
      body.booking_type,
      body.service_fee_payment_method,
    );
    const obligations = activationObligations(
      quote,
      body.service_fee_payment_method,
      body.booking_type,
    );
    // Only wallets the booking actually owes get a frozen receiving account. Laravel's
    // snapshotReceivers() filters cash out and writes no row at all for an all-cash booking, so
    // seeding both wallets unconditionally put a GCash account on screens that owed none.
    const receivers = [
      ...new Set(
        obligations
          .map((o) => o.payment_method)
          .filter((m) => m === 'gcash' || m === 'maya'),
      ),
    ];
    // ParcelResource has an impossible Record<string, never> intersection in generated types.
    const b = {
      id,
      store_id: sample.id,
      store: sample,
      booking_type: body.booking_type,
      status: 'pending',
      currency: 'PHP',
      service_fee: quote.combined_service_fee,
      service_fee_payment_method: body.service_fee_payment_method,
      payment_status: 'pending',
      notes: body.notes ?? null,
      response_deadline_at: new Date(Date.now() + 900000).toISOString(),
      payment_due_at: null,
      payment_correction_due_at: null,
      payment_review_paused_at: null,
      accepted_at: null,
      activated_at: null,
      completed_at: null,
      declined_at: null,
      cancelled_at: null,
      expired_at: null,
      decision_reason: null,
      cancellation_reason: null,
      submitted_pricing_snapshot: {
        ...quote.payment_breakdown,
        deferred_reimbursement_estimates:
          quote.deferred_reimbursement_estimates,
      },
      payment_breakdown: {
        service_fee: {
          amount: quote.combined_service_fee,
          payment_method: body.service_fee_payment_method,
        },
        parcels: quote.payment_breakdown.cod.parcels.map((p, i) => ({
          ...p,
          parcel_id: i + 1,
        })),
        totals: quote.payment_breakdown.totals,
      },
      parcels: body.parcels.map((p, i) => ({
        ...p,
        ...quote.payment_breakdown.cod.parcels[i],
        id: i + 1,
        position: i + 1,
        allocated_fee: quote.line_items[i]!.allocated_fee,
        is_base_fee: false,
        // The server seeds every parcel pending with no custody stamps. Leaving them undefined
        // made `parcel_summary.pending` zero and the owner simulator's receive action dead, so
        // out-of-order receipt could not be reached at all.
        status: 'pending',
        received_at: null,
        receipt_photo_available: false,
        claimed_at: null,
        expired_at: null,
        deferred_cod: p.deferred_cod_requested
          ? {
              reimbursement_breakdown: {
                // A claim-settled booking is repaid in cash only, and that one counter payment
                // also carries the booking service fee — so it gets one option whose total
                // includes the fee, exactly as DeferredCodReimbursementBreakdownResource builds it.
                options: (claimSettled
                  ? (['cash'] as const)
                  : (['cash', 'gcash', 'maya'] as const)
                ).map((payment_method) => {
                  const estimate = quote.deferred_reimbursement_estimates.find(
                    (e) => e.parcel_index === i,
                  )!;
                  const half =
                    payment_method === 'cash'
                      ? estimate.cash
                      : estimate.digital!;
                  const serviceFee =
                    claimSettled && payment_method === 'cash'
                      ? quote.combined_service_fee
                      : '0.00';
                  return {
                    ...half,
                    payment_method,
                    service_fee: serviceFee,
                    total_due: decimal(
                      cents(half.total_due) + cents(serviceFee),
                    ),
                  };
                }),
              },
            }
          : null,
      })),
      payment_obligations: obligations,
      // Structurally real so the payment screen has something to render, and an obviously unusable
      // number so nobody sends money to it. has_private_qr stays false: the store's payment QR is
      // a private backend file fetched with a bearer token, and there is nothing honest to put in
      // its place. Instructions are null because a demo store has authored none — the screen
      // renders whatever a real store returns and nothing when it returns nothing.
      payment_receiver_instructions: receivers.map((provider) => ({
        provider,
        account_identifier: '0917 000 0000',
        masked_identifier: '0917 ••• 0000',
        payment_instructions: null,
        has_private_qr: false,
      })),
      allowed_actions: ['cancel'],
      created_at: now,
      updated_at: now,
    } as unknown as Booking;
    summarise(b);
    bookings.set(id, b);
    payments.set(id, []);
    return detail(id);
  },
  detail: async (id: number) => detail(id),
  paymentPage: async (id: number, _page?: number) => {
    detail(id);
    return {
      data: [...(payments.get(id) ?? [])],
      meta: { current_page: 1, last_page: 1 },
    };
  },
  qr: async (id: number) => {
    const b = detail(id);
    return {
      booking_qr: `booking:${id}`,
      expires_at: new Date(Date.parse(b.created_at!) + 86400000).toISOString(),
    };
  },
  /**
   * The shopper half of the claim flow. The real endpoint 409s with CLAIM_QR_NOT_READY unless the
   * booking is active and the parcel is received, so the demo refuses on the same two conditions
   * rather than handing out a code the owner could never redeem.
   */
  claimQr: async (id: number, parcel: number) => {
    const b = detail(id);
    const target = b.parcels?.find((p) => p.id === parcel);
    if (b.status !== 'active' || target?.status !== 'received')
      throw new Error(
        'This parcel has no claim QR yet. It is issued once the store records the parcel as received.',
      );
    const slot = `${id}:${parcel}`;
    const generation = claimGenerations.get(slot) ?? 1;
    claimGenerations.set(slot, generation);
    return {
      qr_payload: `abotsari_claim:v1:ui-demo-${id}-${parcel}-g${generation}`,
      generation,
      expires_at: new Date(Date.now() + 600000).toISOString(),
    };
  },
  regenerateClaimQr: async (id: number, parcel: number, _key?: string) => {
    const slot = `${id}:${parcel}`;
    claimGenerations.set(slot, (claimGenerations.get(slot) ?? 1) + 1);
    return demoBookingApi.claimQr(id, parcel);
  },
  cancel: async (id: number, reason: string, _key?: string) => {
    const b = detail(id);
    b.status = 'cancelled';
    b.cancellation_reason = reason;
    b.allowed_actions = [];
    bookings.set(id, b);
    return detail(id);
  },
  pay: async (
    id: number,
    body: {
      payment_method?: string | null;
      submitted_amount: string | number;
      external_reference?: string | null;
      allocations?:
        { payment_obligation_id: number; amount: string | number }[] | null;
    },
    _key?: string,
    _proof?: unknown,
  ): Promise<Payment> => {
    const b = detail(id);
    const amount = String(body.submitted_amount);
    const payment: Payment = {
      id: -(payments.get(id)!.length + 1),
      booking_id: id,
      purpose: 'booking',
      payment_method: body.payment_method ?? 'gcash',
      amount,
      submitted_amount: amount,
      expected_amount: amount,
      variance_amount: '0.00',
      variance_classification: 'exact',
      currency: 'PHP',
      external_reference: body.external_reference ?? null,
      proof_available: false,
      status: 'submitted',
      rejection_reason: null,
      submitted_at: new Date().toISOString(),
      verified_at: null,
      rejected_at: null,
    };
    payments.get(id)!.push(payment);
    // Mirrors the server: the window pauses only once every wallet still owed has a receipt in
    // review, and never while cash is still owed at the counter.
    const { due, providers } = activationDue(b);
    const inReview = payments
      .get(id)!
      .filter((p) => p.status === 'submitted')
      .map((p) => p.payment_method);
    const paused =
      !due.some((o) => o.payment_method === 'cash') &&
      providers.every((p) => inReview.includes(p));
    b.payment_review_paused_at = paused
      ? (b.payment_review_paused_at ?? payment.submitted_at)
      : null;
    bookings.set(id, b);
    return payment;
  },
};
