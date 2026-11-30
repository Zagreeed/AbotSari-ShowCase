import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { getApiClient } from '@/lib/api-client';
import {
  previousName,
  shortRange,
  weekdayLetter,
  windowsFor,
} from '@/features/store-owner/earnings/earnings-api';
import {
  BreakdownScreen,
  CalendarScreen,
  EarningsScreen,
  ExampleScreen,
  LedgerScreen,
  MethodsScreen,
  RecordScreen,
} from '@/features/store-owner/earnings/earnings-screens';

jest.mock('expo-router', () => ({
  useLocalSearchParams: jest.fn(() => ({})),
  usePathname: () => '/store-owner/earnings',
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    setParams: jest.fn(),
    dismissTo: jest.fn(),
    canGoBack: () => true,
  },
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ actor: 'store-owner', user: { id: 7, name: 'Rosa' } }),
}));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));

// --- fixtures: shaped like the API's resources ---------------------------------------------------

const earnings = (over: Record<string, unknown> = {}) => ({
  total: '401.00',
  service_fee_total: '375.00',
  cod_conversion_fee_total: '26.00',
  currency: 'PHP',
  completed_transactions: 7,
  completed_bookings: 7,
  completed_parcels: 12,
  from: null,
  to: null,
  days: [
    { date: '2026-09-14', total: '50.00' },
    { date: '2026-09-15', total: '25.00' },
    { date: '2026-09-16', total: '100.00' },
    { date: '2026-09-17', total: '25.00' },
    { date: '2026-09-18', total: '50.00' },
    { date: '2026-09-19', total: '63.00' },
    { date: '2026-09-20', total: '88.00' },
  ],
  by_method: [
    { method: 'cash', total: '150.00' },
    { method: 'gcash', total: '138.00' },
    { method: 'maya', total: '113.00' },
  ],
  deferred_cod_premium_total: '24.00',
  deferred_cod_premium_bookings: 1,
  ...over,
});

const tx = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  booking_type: 'on_demand',
  status: 'completed',
  service_fee: '75.00',
  currency: 'PHP',
  payment: { method: 'gcash', status: 'confirmed' },
  parcels: [
    { size_category: 'small' },
    { size_category: 'small' },
    { size_category: 'small' },
  ],
  shopper: { id: 3, first_name: 'Iris', last_initial: 'F' },
  earned: { service_fee: '75.00', cod_conversion_fee: '13.00', total: '88.00' },
  completed_at: '2026-09-20T03:00:00Z',
  ...over,
});

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const fail = (status: number, message: string) => ({
  error: { message },
  response: { ok: false, status, headers: { get: () => null } },
});

type Api = {
  now: ReturnType<typeof earnings>;
  before: ReturnType<typeof earnings>;
  ledger: ReturnType<typeof tx>[];
  ledgerTotal: number;
  lastPage: number;
  booking: Record<string, unknown>;
  fail: Partial<Record<string, ReturnType<typeof fail>>>;
};
let api: Api;
let GET: jest.Mock;

function serve(week = windowsFor('week')) {
  GET = jest.fn(
    async (
      path: string,
      init?: { params?: { query?: Record<string, unknown> } },
    ) => {
      if (api.fail[path]) return api.fail[path];
      const query = init?.params?.query ?? {};
      switch (path) {
        case '/store-owner/earnings':
          return ok({
            data:
              query.from === week.previous.from && query.to === week.previous.to
                ? api.before
                : api.now,
          });
        case '/store-owner/transactions': {
          const page = Number(query.page ?? 1);
          return ok({
            data: page === 1 ? api.ledger : [tx(999)],
            meta: {
              current_page: page,
              last_page: api.lastPage,
              total: api.ledgerTotal,
            },
          });
        }
        case '/store-owner/dashboard/summary':
          return ok({ data: { held_parcels: 4, pending_parcels: 3 } });
        case '/store-owner/payment-references':
          return ok({ data: [], meta: { total: 2 } });
        case '/store-owner/ratings':
          return ok({
            data: [],
            meta: { aggregate: { average: 4.8, count: 23 } },
          });
        case '/store-owner/access-status':
          return ok({
            data: {
              available_credits: 6,
              reserved_credits: 10,
              credit_balance: 16,
              credits_low: false,
            },
          });
        case '/store-owner/bookings/{booking}':
          return ok({ data: api.booking });
        case '/store-owner/store/settings':
          return ok({
            data: {
              small_parcel_fee: '25.00',
              medium_parcel_fee: '50.00',
              cod_conversion_enabled: true,
              cod_conversion_rate: '2.00',
            },
          });
        default:
          throw new Error(`Unexpected GET ${path}`);
      }
    },
  );
  jest.mocked(getApiClient).mockReturnValue({ GET } as never);
}

function mount(element: ReactElement, params: Record<string, string> = {}) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false, gcTime: Infinity } },
        })
      }
    >
      {element}
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
  api = {
    now: earnings(),
    before: earnings({ total: '310.00' }),
    ledger: [
      tx(1047),
      tx(1034, {
        booking_type: 'pre_scheduled',
        parcels: [{ size_category: 'medium' }],
        shopper: { id: 4, first_name: 'Ben', last_initial: 'G' },
        earned: {
          service_fee: '50.00',
          cod_conversion_fee: '13.00',
          total: '63.00',
        },
        completed_at: '2026-09-19T03:00:00Z',
      }),
      tx(1028, {
        booking_type: 'walk_in',
        parcels: [{ size_category: 'small' }, { size_category: 'small' }],
        shopper: { id: 5, first_name: 'Marco', last_initial: 'D' },
        earned: {
          service_fee: '50.00',
          cod_conversion_fee: '0.00',
          total: '50.00',
        },
        completed_at: '2026-09-18T03:00:00Z',
      }),
    ],
    ledgerTotal: 7,
    lastPage: 1,
    booking: {},
    fail: {},
  };
  serve();
});

// --- the window maths -------------------------------------------------------------------------------

describe('windows', () => {
  it('compares each tab with the same stretch before it', () => {
    expect(windowsFor('day', undefined, '2026-09-20')).toEqual({
      range: { from: '2026-09-20', to: '2026-09-20' },
      previous: { from: '2026-09-19', to: '2026-09-19' },
    });
    // 20 Sep 2026 is a Sunday: the week is Monday 14 to today.
    expect(windowsFor('week', undefined, '2026-09-20')).toEqual({
      range: { from: '2026-09-14', to: '2026-09-20' },
      previous: { from: '2026-09-07', to: '2026-09-13' },
    });
    expect(windowsFor('month', undefined, '2026-09-20')).toEqual({
      range: { from: '2026-09-01', to: '2026-09-20' },
      previous: { from: '2026-08-01', to: '2026-08-20' },
    });
    // The 31st against a 30-day month stops at its last day.
    expect(windowsFor('month', undefined, '2026-10-31').previous).toEqual({
      from: '2026-09-01',
      to: '2026-09-30',
    });
    expect(
      windowsFor(
        'custom',
        { from: '2026-09-16', to: '2026-09-19' },
        '2026-09-20',
      ).previous,
    ).toEqual({ from: '2026-09-12', to: '2026-09-15' });
  });

  it('names dates the way the awning reads them', () => {
    expect(shortRange({ from: '2026-09-14', to: '2026-09-20' })).toBe(
      '14-20 Sep',
    );
    expect(shortRange({ from: '2026-09-28', to: '2026-10-03' })).toBe(
      '28 Sep - 3 Oct',
    );
    expect(shortRange({ from: '2026-09-20', to: '2026-09-20' })).toBe('20 Sep');
    expect(shortRange({ from: '2025-12-30', to: '2026-01-02' })).toBe(
      '30 Dec 2025 - 2 Jan 2026',
    );
    expect(
      previousName('custom', { from: '2026-09-12', to: '2026-09-15' }),
    ).toBe('12-15 Sep');
    expect(['2026-09-14', '2026-09-20'].map(weekdayLetter)).toEqual(['M', 'S']);
  });
});

// --- the overview -----------------------------------------------------------------------------------

describe('Earnings overview', () => {
  it('fills the alkansya from the server and compares it with last week', async () => {
    mount(<EarningsScreen />);
    expect(await screen.findByText('₱401.00')).toBeTruthy();
    expect(screen.getByText('This week')).toBeTruthy();
    expect(screen.getByLabelText('₱91 more than last week')).toBeTruthy();
    expect(screen.getByText('₱375.00')).toBeTruthy();
    expect(screen.getByText('94%')).toBeTruthy();
    expect(screen.getByText('6%')).toBeTruthy();
    expect(screen.getByText('₱310.00')).toBeTruthy();
    expect(screen.getByText('Last week')).toBeTruthy();
    // Beat last week: the banderitas hang.
    expect(screen.getByTestId('earnings-bunting')).toBeTruthy();
    // Stickers: bookings, parcels, and the derived average (401 / 12 = 33).
    expect(screen.getByLabelText('7 bookings')).toBeTruthy();
    expect(screen.getByLabelText('12 parcels handed over')).toBeTruthy();
    expect(screen.getByLabelText('₱33 per parcel, average')).toBeTruthy();
    // Both windows were asked for, never computed on the phone.
    const week = windowsFor('week');
    const asked = GET.mock.calls
      .filter(([p]) => p === '/store-owner/earnings')
      .map(([, init]) => init.params.query);
    expect(asked).toEqual(expect.arrayContaining([week.range, week.previous]));
  });

  it('hangs no banderitas when the week did not beat the one before', async () => {
    api.before = earnings({ total: '500.00' });
    mount(<EarningsScreen />);
    expect(
      await screen.findByLabelText('₱99 less than last week'),
    ).toBeTruthy();
    expect(screen.queryByTestId('earnings-bunting')).toBeNull();
  });

  it('an empty window is a dashed door, an empty jar, and a way to another period', async () => {
    api.now = earnings({
      total: '0.00',
      service_fee_total: '0.00',
      cod_conversion_fee_total: '0.00',
      completed_bookings: 0,
      completed_parcels: 0,
    });
    mount(<EarningsScreen />);
    expect(await screen.findByText('₱0 yet')).toBeTruthy();
    expect(
      screen.getByText(
        'No coins yet this week. A booking’s fees drop in when it is completed.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('earnings-bunting')).toBeNull();
    expect(screen.queryByTestId('latest-slip')).toBeNull();
    expect(screen.queryByTestId('closer-look')).toBeNull();
    fireEvent.press(screen.getByTestId('choose-period'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/store-owner/earnings/calendar',
      params: windowsFor('week').range,
    });
  });

  it('switches tabs through the URL; Custom opens the calendar', async () => {
    mount(<EarningsScreen />);
    await screen.findByText('₱401.00');
    fireEvent.press(screen.getByTestId('period-day'));
    expect(router.setParams).toHaveBeenLastCalledWith({
      period: 'day',
      from: undefined,
      to: undefined,
    });
    fireEvent.press(screen.getByTestId('period-custom'));
    expect(router.push).toHaveBeenLastCalledWith(
      expect.objectContaining({ pathname: '/store-owner/earnings/calendar' }),
    );
  });

  it('a custom window reads its own dates and compares with the same length before', async () => {
    mount(<EarningsScreen />, {
      period: 'custom',
      from: '2026-09-16',
      to: '2026-09-19',
    });
    expect(await screen.findByText('Your dates')).toBeTruthy();
    expect(screen.getByText('16-19 Sep, Philippine time')).toBeTruthy();
    expect(GET).toHaveBeenCalledWith('/store-owner/earnings', {
      params: { query: { from: '2026-09-12', to: '2026-09-15' } },
    });
  });

  it('each tag in your care opens where that work is', async () => {
    mount(<EarningsScreen />);
    expect(await screen.findByLabelText('4 parcels held')).toBeTruthy();
    fireEvent.press(screen.getByTestId('care-held'));
    expect(router.push).toHaveBeenLastCalledWith('/store-owner/parcels');
    fireEvent.press(screen.getByTestId('care-on-the-way'));
    expect(router.push).toHaveBeenLastCalledWith('/store-owner/parcels');
    expect(await screen.findByLabelText('2 payments to confirm')).toBeTruthy();
    fireEvent.press(screen.getByTestId('care-payments'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/store-owner/bookings',
      params: { tab: 'payments' },
    });
  });

  it('the latest three open their records, and the ledger is one tap away', async () => {
    mount(<EarningsScreen />);
    expect(await screen.findByText('Showing 3 of 7')).toBeTruthy();
    expect(screen.getByText('3 small')).toBeTruthy();
    expect(screen.getByText('Pre-Scheduled')).toBeTruthy();
    fireEvent.press(screen.getByTestId('ledger-line-1034'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/store-owner/earnings/records/[id]',
      params: { id: '1034' },
    });
    fireEvent.press(screen.getByTestId('open-ledger'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/store-owner/earnings/ledger',
      params: windowsFor('week').range,
    });
    fireEvent.press(screen.getByTestId('see-all'));
    expect(router.push).toHaveBeenCalledTimes(2 + 1);
  });

  it('the medal opens Reviews and the ticket opens credits', async () => {
    mount(<EarningsScreen />);
    expect(
      await screen.findByLabelText('Rating 4.8 from 23 reviews'),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('rating-medal'));
    expect(router.push).toHaveBeenLastCalledWith('/store-owner/reviews');
    expect(await screen.findByText('Next 6 parcels covered')).toBeTruthy();
    fireEvent.press(screen.getByTestId('earnings-top-up'));
    expect(router.push).toHaveBeenLastCalledWith('/store-owner/credits');
  });

  it('a ratings or credits load that failed is never shown as none', async () => {
    api.fail['/store-owner/ratings'] = fail(500, 'Server error');
    api.fail['/store-owner/access-status'] = fail(500, 'Server error');
    mount(<EarningsScreen />);
    expect(
      await screen.findByText('Your credit counts didn’t load.'),
    ).toBeTruthy();
    expect(await screen.findByText('See reviews')).toBeTruthy();
    expect(screen.queryByText('No reviews yet')).toBeNull();
  });

  it('the taped note shows real coins per day, how shoppers paid, and the premiums apart', async () => {
    mount(<EarningsScreen />);
    expect(await screen.findByTestId('day-bars')).toBeTruthy();
    expect(screen.getByLabelText('GCash ₱138.00')).toBeTruthy();
    expect(screen.getByLabelText('Cash ₱150.00')).toBeTruthy();
    expect(
      screen.getByText(
        'Paid on 1 booking in this period (₱24.00). Not counted in earnings yet.',
      ),
    ).toBeTruthy();
    // No sample figures or "Soon" stamp: these are the server's.
    expect(screen.queryByText(/Sample figures/)).toBeNull();
    expect(screen.queryByText('Soon')).toBeNull();
  });

  it('a window too long for bars says how to see them', async () => {
    mount(<EarningsScreen />, {
      period: 'custom',
      from: '2026-07-01',
      to: '2026-09-19',
    });
    expect(
      await screen.findByText('Pick 31 days or fewer to see coins per day.'),
    ).toBeTruthy();
  });

  it('a failed load says so, with a reload and a way back', async () => {
    api.fail['/store-owner/earnings'] = fail(500, 'Server error');
    mount(<EarningsScreen />);
    expect(await screen.findByText('Your earnings didn’t load')).toBeTruthy();
    api.fail = {};
    fireEvent.press(screen.getByText('Reload earnings'));
    expect(await screen.findByText('₱401.00')).toBeTruthy();
  });

  it('offline keeps the figures and says they may be old', async () => {
    jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
      (listener as (s: { isConnected: boolean }) => void)({
        isConnected: false,
      });
      return jest.fn();
    });
    mount(<EarningsScreen />);
    expect(await screen.findByText('₱401.00')).toBeTruthy();
    expect(screen.getByText(/These figures may be out of date/)).toBeTruthy();
  });
});

// --- the pages after it --------------------------------------------------------------------------------

describe('Ledger and its pages', () => {
  const window = { from: '2026-09-14', to: '2026-09-20' };

  it('lists the completed bookings under the server’s total, and loads more', async () => {
    api.lastPage = 2;
    api.ledger = [tx(1047), tx(1028, { earned: undefined })];
    mount(<LedgerScreen />, window);
    expect(await screen.findByText('₱401.00')).toBeTruthy();
    expect(screen.getByText('14-20 Sep, newest first')).toBeTruthy();
    // A completed row whose fee isn't confirmed shows no amount.
    expect(screen.getByText('Not counted yet')).toBeTruthy();
    expect(GET).toHaveBeenCalledWith('/store-owner/transactions', {
      params: {
        query: expect.objectContaining({ status: 'completed', ...window }),
      },
    });
    fireEvent.press(screen.getByTestId('load-more'));
    expect(await screen.findByTestId('ledger-line-999')).toBeTruthy();
    fireEvent.press(screen.getByTestId('view-breakdown'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/store-owner/earnings/breakdown',
      params: window,
    });
  });

  it('the breakdown shows both towers and keeps premiums apart', async () => {
    mount(<BreakdownScreen />, window);
    expect(await screen.findByTestId('towers')).toBeTruthy();
    expect(screen.getByLabelText('Service fees: ₱375.00, 94%')).toBeTruthy();
    expect(screen.getByText('Deferred COD premiums are separate')).toBeTruthy();
  });

  it('how shoppers paid adds up to the same total', async () => {
    mount(<MethodsScreen />, window);
    expect(
      await screen.findByText('All three add up to the same ₱401.00'),
    ).toBeTruthy();
    expect(screen.queryByText('What the app can show today')).toBeNull();
  });

  it('the example is labelled as one, and adds up from the store’s own fees', async () => {
    mount(<ExampleScreen />, window);
    expect(
      screen.getByText(
        'Example: 3 small parcels, ₱650 COD online',
      ),
    ).toBeTruthy();
    // 3 × ₱25 fees, plus 2% of ₱650 rounded up to ₱13.
    expect(
      await screen.findByText(
        'Drops into your alkansya: ₱75 parcel fees and ₱13 conversion.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('₱738.00')).toBeTruthy();
    expect(screen.getByText('₱88.00')).toBeTruthy();
  });

  it('a record splits what dropped in from what only passed through, and keeps the premium apart', async () => {
    api.booking = {
      id: 1021,
      booking_type: 'on_demand',
      status: 'completed',
      shopper: { id: 6, first_name: 'Rosa', last_initial: 'T' },
      earned: {
        service_fee: '100.00',
        cod_conversion_fee: '0.00',
        total: '100.00',
      },
      fee_breakdown: {
        combined_service_fee: '100.00',
        line_items: [
          {
            parcel_id: 1,
            parcel_index: 1,
            size_category: 'medium',
            allocated_fee: '50.00',
            is_base_fee: false,
          },
          {
            parcel_id: 2,
            parcel_index: 2,
            size_category: 'medium',
            allocated_fee: '50.00',
            is_base_fee: false,
          },
        ],
      },
      payment_breakdown: {
        parcels: [],
        totals: { cod_amount: '800.00', grand_total: '924.00' },
      },
      parcels: [
        {
          size_category: 'medium',
          deferred_cod: {
            status: 'reimbursed',
            reimbursement_breakdown: { options: [{ premium_fee: '24.00' }] },
          },
        },
        { size_category: 'medium', deferred_cod: null },
      ],
    };
    mount(<RecordScreen />, { id: '1021' });
    expect((await screen.findAllByText('₱100.00')).length).toBe(2);
    expect(screen.getByText('2 medium parcels × ₱50')).toBeTruthy();
    expect(screen.getByText('2 parcels, Deferred COD')).toBeTruthy();
    expect(screen.getByText('₱800.00')).toBeTruthy();
    expect(screen.getByText('₱924.00')).toBeTruthy();
    expect(screen.getByText('₱24.00 Deferred COD premium')).toBeTruthy();
  });
});

describe('Calendar', () => {
  it('picks a range on the grid and applies it to the overview', () => {
    mount(<CalendarScreen />, { from: '2026-09-14', to: '2026-09-20' });
    fireEvent.press(screen.getByTestId('day-2026-09-03'));
    fireEvent.press(screen.getByTestId('day-2026-09-09'));
    fireEvent.press(screen.getByTestId('apply-range'));
    expect(router.dismissTo).toHaveBeenLastCalledWith({
      pathname: '/store-owner/earnings',
      params: { period: 'custom', from: '2026-09-03', to: '2026-09-09' },
    });
  });

  it('an end before the start is an error at the field, and Apply waits', () => {
    mount(<CalendarScreen />, { from: '2026-09-14', to: '2026-09-10' });
    expect(screen.getByTestId('range-error')).toBeTruthy();
    fireEvent.press(screen.getByTestId('apply-range'));
    expect(router.dismissTo).not.toHaveBeenCalled();
  });

  it('a window longer than the server takes is refused before Apply', () => {
    mount(<CalendarScreen />, { from: '2025-01-01', to: '2026-09-10' });
    expect(screen.getByText('Pick 366 days or fewer.')).toBeTruthy();
  });

  it('never offers a day after today, nor a month after this one', async () => {
    mount(<CalendarScreen />);
    await waitFor(() =>
      expect(screen.getByTestId('month-next')).toBeDisabled(),
    );
  });
});
