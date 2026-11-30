/**
 * Owner parcel fixtures, shaped like `BookingResource` / `ParcelResource` / `TransactionResource`
 * from the generated contract. The people and numbers follow the approved parcels mocks.
 */
type Row = Record<string, unknown>;

export const parcel = (
  id: number,
  position: number,
  extra: Row = {},
): Row & { id: number; status: string } => ({
  id,
  position,
  courier_name: 'J&T Express',
  tracking_number: `JT10450${position}`,
  description: null,
  size_category: 'small',
  content_category: 'clothing_accessories',
  is_cod: false,
  cod_amount: '0.00',
  cod_funding_mode: 'none',
  digital_payment_provider: null,
  status: 'pending',
  expected_from: null,
  expected_until: null,
  reservation_expires_at: '2026-09-29T10:00:00Z',
  received_at: null,
  receipt_photo_available: false,
  claimed_at: null,
  expired_at: null,
  ...extra,
});

const summary = (parcels: { status: string }[]) => ({
  total: parcels.length,
  pending: parcels.filter((p) => p.status === 'pending').length,
  received: parcels.filter((p) => p.status === 'received').length,
  claimed: parcels.filter((p) => p.status === 'claimed').length,
  expired: parcels.filter((p) => p.status === 'expired').length,
});

export const booking = (extra: Row & { parcels?: Row[] } = {}) => {
  const parcels = (extra.parcels as
    ReturnType<typeof parcel>[] | undefined) ?? [parcel(1, 1)];
  return {
    id: 1045,
    booking_type: 'on_demand',
    status: 'active',
    service_fee: '50.00',
    service_fee_payment_method: 'gcash',
    currency: 'PHP',
    notes: null as string | null,
    accepted_at: null as string | null,
    activated_at: null as string | null,
    completed_at: null as string | null,
    updated_at: '2026-09-28T01:00:00Z',
    shopper: { id: 5, first_name: 'Mia', last_initial: 'T.' },
    payment_obligations: [],
    ...extra,
    parcels,
    parcel_summary: summary(parcels),
  };
};

export const LONG_NOTE =
  'Please message me when the SPX parcel arrives. I’ll come right after work, around 6 PM, before the space hold ends. The earbuds are a birthday gift, so please keep the box out of sight from the counter if you can. Thank you po!';

/** Mia #1045, On-Demand, both parcels arriving; parcel 2 carries ₱650 COD funded by GCash. */
export const mia = (extra: Row = {}) =>
  booking({
    notes: LONG_NOTE,
    parcels: [
      parcel(51, 1, { description: 'Brown paper mailer, soft package.' }),
      parcel(52, 2, {
        courier_name: 'SPX',
        tracking_number: 'SP1045002',
        content_category: 'electronics_gadgets',
        is_cod: true,
        cod_amount: '650.00',
        cod_funding_mode: 'digital',
        digital_payment_provider: 'gcash',
      }),
    ],
    ...extra,
  });

/** Ella #1046, Pre-Scheduled: COD parcel 1 received (courier paid), parcel 2 received, parcel 3 arriving. */
export const ella = (extra: Row = {}) =>
  booking({
    id: 1046,
    booking_type: 'pre_scheduled',
    shopper: { id: 6, first_name: 'Ella', last_initial: 'V.' },
    notes: 'Leave the boxes together, please.',
    parcels: [
      parcel(61, 1, {
        courier_name: 'Shopee Xpress',
        tracking_number: 'SP1046001',
        is_cod: true,
        cod_amount: '650.00',
        cod_funding_mode: 'digital',
        digital_payment_provider: 'gcash',
        status: 'received',
        received_at: '2026-09-27T02:12:00Z',
        receipt_photo_available: true,
        expected_from: '2026-09-27',
        expected_until: '2026-09-29',
        courier_settlement: {
          id: 9,
          parcel_id: 61,
          status: 'paid',
          funding_source: 'prefunded_digital',
          expected_cod_amount: '650.00',
          actual_cod_amount: '650.00',
          paid_at: '2026-09-27T02:10:00Z',
        },
      }),
      parcel(62, 2, {
        courier_name: 'LBC',
        tracking_number: 'LB1046002',
        size_category: 'medium',
        status: 'received',
        received_at: '2026-09-27T03:00:00Z',
        receipt_photo_available: true,
        expected_from: '2026-09-27',
        expected_until: '2026-09-29',
      }),
      parcel(63, 3, {
        courier_name: 'Ninja Van',
        tracking_number: 'NV1046003',
        expected_from: '2026-09-28',
        expected_until: '2026-09-30',
      }),
    ],
    ...extra,
  });

/** Ana #1043, Walk-In, all three received. */
export const ana = () =>
  booking({
    id: 1043,
    booking_type: 'walk_in',
    shopper: { id: 7, first_name: 'Ana', last_initial: 'R.' },
    parcels: [
      parcel(31, 1, {
        status: 'received',
        received_at: '2026-09-27T07:10:00Z',
        receipt_photo_available: true,
      }),
      parcel(32, 2, {
        courier_name: 'SPX',
        status: 'received',
        received_at: '2026-09-27T07:42:00Z',
        receipt_photo_available: true,
      }),
      parcel(33, 3, {
        courier_name: 'Ninja Van',
        status: 'received',
        received_at: '2026-09-27T08:05:00Z',
        receipt_photo_available: true,
      }),
    ],
  });

/** Paolo #1041, Pre-Scheduled, one parcel received. */
export const paolo = () =>
  booking({
    id: 1041,
    booking_type: 'pre_scheduled',
    shopper: { id: 8, first_name: 'Paolo', last_initial: 'L.' },
    parcels: [
      parcel(11, 1, {
        tracking_number: 'JT1041001',
        content_category: 'shoes_bags',
        description: 'Shoe box inside a black plastic bag.',
        status: 'received',
        received_at: '2026-09-28T01:14:00Z',
        receipt_photo_available: true,
        expected_from: '2026-09-27',
        expected_until: '2026-09-28',
      }),
    ],
  });

/** Iris #1047, Walk-In, completed: ₱75 fees + ₱13 conversion, ₱650 COD passed to the courier. */
export const iris = () =>
  booking({
    id: 1047,
    booking_type: 'walk_in',
    status: 'completed',
    shopper: { id: 9, first_name: 'Iris', last_initial: 'F.' },
    accepted_at: '2026-09-18T08:02:00Z',
    activated_at: '2026-09-18T09:15:00Z',
    completed_at: '2026-09-20T06:35:00Z',
    earned: {
      service_fee: '75.00',
      cod_conversion_fee: '13.00',
      total: '88.00',
    },
    parcels: [
      parcel(71, 1, {
        tracking_number: 'JT1047001',
        status: 'claimed',
        received_at: '2026-09-19T02:12:00Z',
        claimed_at: '2026-09-20T06:31:00Z',
        receipt_photo_available: true,
      }),
      parcel(72, 2, {
        courier_name: 'SPX',
        tracking_number: 'SP1047002',
        is_cod: true,
        cod_amount: '650.00',
        status: 'claimed',
        received_at: '2026-09-19T02:41:00Z',
        claimed_at: '2026-09-20T06:33:00Z',
        receipt_photo_available: true,
        courier_settlement: {
          id: 10,
          parcel_id: 72,
          status: 'paid',
          funding_source: 'prefunded_digital',
          expected_cod_amount: '650.00',
          actual_cod_amount: '650.00',
          paid_at: '2026-09-19T02:40:00Z',
        },
      }),
      parcel(73, 3, {
        courier_name: 'Ninja Van',
        tracking_number: 'NV1047003',
        status: 'claimed',
        received_at: '2026-09-19T06:05:00Z',
        claimed_at: '2026-09-20T06:35:00Z',
        receipt_photo_available: true,
      }),
    ],
  });

export const transaction = (extra: Row = {}) => ({
  id: 1047,
  booking_type: 'walk_in',
  status: 'completed',
  service_fee: '75.00',
  currency: 'PHP',
  payment: { method: 'gcash', status: 'confirmed' },
  parcels: [parcel(71, 1), parcel(72, 2), parcel(73, 3)],
  shopper: { id: 9, first_name: 'Iris', last_initial: 'F.' },
  earned: { service_fee: '75.00', cod_conversion_fee: '13.00', total: '88.00' },
  completed_at: '2026-09-20T06:35:00Z',
  terminal_at: '2026-09-20T06:35:00Z',
  created_at: '2026-09-18T08:00:00Z',
  ...extra,
});

export const page = <T>(data: T[], current = 1, last = 1) => ({
  data,
  meta: { current_page: current, last_page: last, total: data.length },
});

export const dashboard = (extra: Row = {}) => ({
  pending_requests: 0,
  payment_required_bookings: 0,
  active_bookings: 4,
  pending_parcels: 3,
  held_parcels: 6,
  credits: { credit_balance: 20, reserved_credits: 3, available_credits: 17 },
  next_response_deadline_at: null,
  next_payment_deadline_at: null,
  next_reservation_deadline_at: null,
  ...extra,
});

export const availability = () => ({
  store_id: 1,
  max_parcel_capacity: 20,
  held_parcels: 5,
  reserved_parcels: 9,
  is_bookable: true,
  unavailable_reasons: [],
  credit_balance: 20,
  reserved_credits: 3,
  available_credits: 17,
});

export const ok = (data: unknown, status = 200) => ({
  data,
  response: { ok: true, status },
});
export const fail = (
  status: number,
  message: string,
  code?: string,
  fields: Record<string, string[]> = {},
) => ({
  error: {
    message,
    errors: code ? { ...fields, domain: [code] } : fields,
  },
  response: { ok: false, status, headers: new Map() },
});
