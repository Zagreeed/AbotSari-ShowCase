import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { getApiClient } from '@/lib/api-client';
import CreditReturnRoute from '@/app/credits/purchases/[id]';
import { Platform, ScrollView } from 'react-native';
import { openCheckout } from '@/features/store-owner/credits/checkout';
import {
  CreditHistoryScreen,
  CreditsScreen,
  HowCreditsWorkScreen,
} from '@/features/store-owner/credits/credits-screens';
import { PlanScreen } from '@/features/store-owner/credits/plan-screen';
import {
  phaseOf,
  PurchaseScreen,
} from '@/features/store-owner/credits/purchase-screen';

jest.mock('expo-router', () => ({
  Redirect: jest.fn(() => null),
  useLocalSearchParams: jest.fn(() => ({})),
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
jest.mock('@/features/store-owner/credits/checkout', () => ({
  ...jest.requireActual('@/features/store-owner/credits/checkout'),
  openCheckout: jest.fn(),
}));

// --- fixtures: shaped like the API's resources ---------------------------------------------------

const PLANS = [
  { id: 1, code: 'sakto', name: 'Sakto', parcel_credits: 15, price: '120.00' },
  { id: 2, code: 'suki', name: 'Suki', parcel_credits: 35, price: '245.00' },
  {
    id: 3,
    code: 'bossing',
    name: 'Bossing',
    parcel_credits: 80,
    price: '480.00',
  },
].map((p) => ({ ...p, currency: 'PHP', is_active: true }));

const access = (over: Record<string, unknown> = {}) => ({
  credit_balance: 16,
  reserved_credits: 10,
  available_credits: 6,
  credits_low: false,
  is_eligible: true,
  unavailable_reasons: [],
  credit_checkout_available: true,
  credit_checkout_test_mode: true,
  ...over,
});

const purchase = (over: Record<string, unknown> = {}) => ({
  id: 18,
  plan_code: 'suki',
  plan_name: 'Suki',
  parcel_credits: 35,
  amount: '245.00',
  currency: 'PHP',
  status: 'pending',
  checkout_url: 'https://checkout.paymongo.com/cs_18',
  payment: null,
  submitted_at: '2026-09-28T02:00:00Z',
  confirmed_at: null,
  rejected_at: null,
  rejection_reason: '',
  ...over,
});

const page = (data: unknown[]) => ({
  data,
  meta: { current_page: 1, last_page: 1 },
});
const ok = (data: unknown, status = 200) => ({
  data,
  response: { ok: true, status },
});
const fail = (status: number, message: string, code?: string) => ({
  error: {
    message,
    errors: code ? { domain: [code] } : undefined,
  },
  response: { ok: false, status, headers: { get: () => null } },
});

type Api = {
  access: ReturnType<typeof access>;
  plans: typeof PLANS;
  purchases: unknown[];
  purchase: ReturnType<typeof purchase>;
  ledger: unknown[];
  fail: Partial<Record<string, ReturnType<typeof fail>>>;
};
let api: Api;
let GET: jest.Mock;
let POST: jest.Mock;

function serve() {
  GET = jest.fn(async (path: string) => {
    if (api.fail[path]) return api.fail[path];
    switch (path) {
      case '/store-owner/access-status':
        return ok({ data: api.access });
      case '/credit-plans':
        return ok(page(api.plans));
      case '/store-owner/credit-purchases':
        return ok(page(api.purchases));
      case '/store-owner/credit-purchases/{purchase}':
        return ok({ data: api.purchase });
      case '/store-owner/credit-ledger':
        return ok(page(api.ledger));
      case '/store-owner/store/settings':
        return ok({
          data: { small_parcel_fee: '25.00', medium_parcel_fee: '50.00' },
        });
      case '/store-owner/earnings':
        return ok({
          data: {
            total: '401.00',
            service_fee_total: '375.00',
            completed_parcels: 12,
          },
        });
      default:
        throw new Error(`Unexpected GET ${path}`);
    }
  });
  POST = jest.fn();
  jest.mocked(getApiClient).mockReturnValue({ GET, POST } as never);
}

function mount(element: ReactElement, params: Record<string, string> = {}) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false, gcTime: Infinity },
            mutations: { gcTime: 0 },
          },
        })
      }
    >
      {element}
    </QueryClientProvider>,
  );
}

const gets = (path: string) =>
  GET.mock.calls.filter(([p]) => p === path).length;
const keyOf = (call: unknown[]) =>
  (call[1] as { params: { header: { 'Idempotency-Key': string } } }).params
    .header['Idempotency-Key'];
const goOffline = () =>
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    (listener as (s: { isConnected: boolean }) => void)({
      isConnected: false,
    });
    return jest.fn();
  });

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
  api = {
    access: access(),
    plans: PLANS,
    purchases: [],
    purchase: purchase(),
    ledger: [],
    fail: {},
  };
  serve();
});

// --- Packages, zero, low --------------------------------------------------------------------------

describe('Packages', () => {
  it('shows every plan on the rack with its gloss, under an awning that carries Back', async () => {
    mount(<CreditsScreen />);
    expect(await screen.findByText('Pick a card from the rack')).toBeTruthy();
    // The hanging count sign and the savings pills were removed from the rack.
    expect(screen.queryByText('6 ready')).toBeNull();
    expect(screen.queryByText('10 set aside')).toBeNull();
    expect(screen.queryByText(/less each than/)).toBeNull();
    expect(screen.getByTestId('credits-back')).toBeTruthy();
    expect(await screen.findByText('Just right for now')).toBeTruthy();
    expect(screen.getByText('For your regulars')).toBeTruthy();
    expect(screen.getByText('Stock up like the boss')).toBeTruthy();
    expect(
      screen.getByText('₱8 each', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByTestId('wait-tag')).toBeNull();

    fireEvent.press(screen.getByTestId('plan-2'));
    expect(router.push).toHaveBeenLastCalledWith(
      '/store-owner/credits/plans/2',
    );
    fireEvent.press(screen.getByTestId('history-row'));
    expect(router.push).toHaveBeenLastCalledWith(
      '/store-owner/credits/history',
    );
    fireEvent.press(screen.getByTestId('how-row'));
    expect(router.push).toHaveBeenLastCalledWith('/store-owner/credits/how');
  });

  it('draws a plan code it has no artwork for as a kraft card with its own name and no gloss', async () => {
    api.plans = [
      {
        ...PLANS[0]!,
        id: 9,
        code: 'pang-negosyo',
        name: 'Pang-negosyo',
        parcel_credits: 50,
        price: '340.00',
      },
    ];
    mount(<CreditsScreen />);
    expect(
      await screen.findByText('Pang-negosyo', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByText('₱6.80 each', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByText('Just right for now')).toBeNull();
  });

  it('a waiting top-up shows its tag, and Continue opens its page, never the checkout', async () => {
    api.purchases = [purchase(), purchase({ id: 6, status: 'confirmed' })];
    mount(<CreditsScreen />);
    expect(
      await screen.findByText('Suki #18 is waiting for payment'),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('wait-continue'));
    expect(router.push).toHaveBeenLastCalledWith(
      '/store-owner/credits/purchases/18',
    );
    expect(openCheckout).not.toHaveBeenCalled();
  });

  it('zero: new requests are on hold, and the rack stays', async () => {
    api.access = access({
      available_credits: 0,
      credit_balance: 10,
      credits_low: true,
    });
    mount(<CreditsScreen />);
    expect(await screen.findByText('New requests are on hold')).toBeTruthy();
    expect(screen.getByText('Top up to take requests again')).toBeTruthy();
    expect(await screen.findByTestId('rack')).toBeTruthy();
  });

  it('low: the balance ticket first; Browse opens the rack, and accepted parcels are one tap away', async () => {
    api.access = access({
      available_credits: 2,
      credit_balance: 12,
      credits_low: true,
    });
    const view = mount(<CreditsScreen />);
    expect(await screen.findByText('Time for a top-up?')).toBeTruthy();
    expect(screen.getByText('2 parcel credits are ready')).toBeTruthy();
    expect(
      screen.getByText(
        'Balance 12 credits. Set-aside credits are used when each parcel arrives.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('rack')).toBeNull();
    fireEvent.press(screen.getByText('View accepted parcels'));
    expect(router.push).toHaveBeenLastCalledWith('/store-owner/parcels');
    fireEvent.press(screen.getByTestId('browse-packs'));
    expect(router.setParams).toHaveBeenCalledWith({ show: 'packs' });

    view.unmount();
    mount(<CreditsScreen />, { show: 'packs' });
    expect(await screen.findByTestId('rack')).toBeTruthy();
  });

  it('says so when no packs are on sale, and offers a reload when they fail to load', async () => {
    api.plans = [];
    const view = mount(<CreditsScreen />);
    expect(await screen.findByText('No credit packs on sale')).toBeTruthy();
    view.unmount();

    api.plans = PLANS;
    api.fail['/credit-plans'] = fail(500, 'Server error');
    mount(<CreditsScreen />);
    expect(await screen.findByText('Credit packs didn’t load')).toBeTruthy();
    delete api.fail['/credit-plans'];
    fireEvent.press(screen.getByText('Reload credit packs'));
    expect(await screen.findByText('For your regulars')).toBeTruthy();
  });

  it('a page that never loaded is a full error with a way back', async () => {
    api.fail['/store-owner/access-status'] = fail(500, 'Server error');
    mount(<CreditsScreen />);
    expect(await screen.findByText('Your credits didn’t load')).toBeTruthy();
    fireEvent.press(screen.getByText('Back to my store'));
    expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/store');
  });
});

// --- Plan detail and Pay --------------------------------------------------------------------------

describe('Plan detail', () => {
  const openSuki = () => mount(<PlanScreen />, { id: '2' });

  it('shows the card, the sum once paid and the estimate, with no sign of a test checkout', async () => {
    openSuki();
    expect(
      await screen.findByLabelText(
        '6 ready now plus 35 from Suki makes 41 once paid',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/test mode/i)).toBeNull();
    expect(screen.queryByText(/no real money/i)).toBeNull();
    expect(
      await screen.findByText(
        'About ₱840 left after the ₱245 card, at your average. The first 8 parcels pay it back.',
      ),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('see-estimate'));
    // 35 credits less the ₱245 card: all small, your ₱31 service-fee average, all medium.
    expect(screen.getByText('₱630')).toBeTruthy();
    expect(screen.getByText('₱840')).toBeTruthy();
    expect(screen.getByText('₱1,505')).toBeTruthy();
    expect(screen.getByText('35 × ₱31')).toBeTruthy();
    expect(screen.getAllByText('− ₱245')).toHaveLength(3);
    expect(screen.getByText('First 8 parcels pay back ₱245')).toBeTruthy();
    expect(screen.getByText('Next 27 are yours')).toBeTruthy();
    expect(screen.getByText('₱245, ₱7 per credit')).toBeTruthy();
  });

  it('says plainly when a dear card’s fees don’t cover its price', async () => {
    api.plans = [{ ...PLANS[1]!, price: '1200.00' }];
    openSuki();
    expect(
      await screen.findByText(
        'At your average, this card’s fees don’t cover its ₱1,200 price yet.',
      ),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('see-estimate'));
    expect(screen.getByText('−₱325')).toBeTruthy();
    expect(screen.queryByText(/pay back/)).toBeNull();
  });

  it('ends the page with Pay instead of pinning it over the card', async () => {
    openSuki();
    expect(await screen.findByText('Pay ₱245.00')).toBeTruthy();
    expect(
      within(screen.UNSAFE_getByType(ScrollView)).getByTestId('pay'),
    ).toBeTruthy();
  });

  it('Pay starts one top-up, opens its checkout, then reads it on its own page', async () => {
    POST.mockResolvedValue(ok({ data: purchase() }, 201));
    jest.mocked(openCheckout).mockResolvedValue('closed');
    openSuki();
    await waitFor(() => expect(screen.getByTestId('pay')).not.toBeDisabled());
    fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/store-owner/credits/purchases/[id]',
        params: { id: '18', via: 'dismissed' },
      }),
    );
    expect(POST).toHaveBeenCalledTimes(1);
    expect(POST.mock.calls[0]![0]).toBe('/store-owner/credit-purchases');
    expect(POST.mock.calls[0]![1].body).toEqual({ credit_plan_id: 2 });
    expect(keyOf(POST.mock.calls[0]!)).toMatch(/^owner-credit-purchase-/);
    expect(openCheckout).toHaveBeenCalledWith(
      'https://checkout.paymongo.com/cs_18',
    );
  });

  it('a return through PayMongo’s page goes to the top-up as a return', async () => {
    POST.mockResolvedValue(ok({ data: purchase() }, 201));
    jest.mocked(openCheckout).mockResolvedValue('returned');
    openSuki();
    await waitFor(() => expect(screen.getByTestId('pay')).not.toBeDisabled());
    fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/store-owner/credits/purchases/[id]',
        params: { id: '18', via: 'return' },
      }),
    );
  });

  it('409 CREDIT_PURCHASE_OPEN shows the server’s words and re-reads the top-ups', async () => {
    POST.mockResolvedValue(
      fail(
        409,
        'Suki #18 is still waiting for payment. Finish or cancel it first.',
        'CREDIT_PURCHASE_OPEN',
      ),
    );
    openSuki();
    await waitFor(() => expect(screen.getByTestId('pay')).not.toBeDisabled());
    const before = gets('/store-owner/credit-purchases');
    api.purchases = [purchase()];
    fireEvent.press(screen.getByTestId('pay'));
    expect(
      await screen.findByText('Finish or cancel Suki #18 first.'),
    ).toBeTruthy();
    expect(gets('/store-owner/credit-purchases')).toBeGreaterThan(before);
    expect(openCheckout).not.toHaveBeenCalled();
  });

  it('503 and 429 are refusals: the message shows and Pay stays ready', async () => {
    POST.mockResolvedValueOnce(
      fail(
        503,
        'Credit checkout is not available right now. Try again in a few minutes.',
        'CREDIT_CHECKOUT_UNAVAILABLE',
      ),
    ).mockResolvedValueOnce(fail(429, 'Too Many Attempts.'));
    openSuki();
    await waitFor(() => expect(screen.getByTestId('pay')).not.toBeDisabled());
    fireEvent.press(screen.getByTestId('pay'));
    expect(
      await screen.findByText(
        'Credit checkout is not available right now. Try again in a few minutes.',
      ),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('pay'));
    expect(
      await screen.findByText(
        'Too many tries just now. Wait a minute, then pay again.',
      ),
    ).toBeTruthy();
    // Each refusal was definitive, so each press was a fresh top-up.
    expect(keyOf(POST.mock.calls[0]!)).not.toBe(keyOf(POST.mock.calls[1]!));
  });

  it('a timeout is unknown: it re-reads the top-ups, never resends by itself, and Pay replays the same key', async () => {
    POST.mockRejectedValueOnce(new TypeError('Network request failed'));
    openSuki();
    await waitFor(() => expect(screen.getByTestId('pay')).not.toBeDisabled());
    const before = gets('/store-owner/credit-purchases');
    fireEvent.press(screen.getByTestId('pay'));
    expect(
      await screen.findByText('We couldn’t confirm your top-up started'),
    ).toBeTruthy();
    expect(gets('/store-owner/credit-purchases')).toBeGreaterThan(before);
    expect(POST).toHaveBeenCalledTimes(1);

    POST.mockResolvedValueOnce(ok({ data: purchase() }, 201));
    jest.mocked(openCheckout).mockResolvedValue('closed');
    fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(POST).toHaveBeenCalledTimes(2));
    expect(keyOf(POST.mock.calls[1]!)).toBe(keyOf(POST.mock.calls[0]!));
  });

  it('a waiting top-up disables Pay and names it', async () => {
    api.purchases = [purchase()];
    openSuki();
    expect(
      await screen.findByText('Finish or cancel Suki #18 first.'),
    ).toBeTruthy();
    expect(screen.getByTestId('pay')).toBeDisabled();
  });

  it('paused checkout disables Pay', async () => {
    api.access = access({
      credit_checkout_available: false,
      credit_checkout_test_mode: false,
    });
    openSuki();
    expect(await screen.findByText('Buying credits is paused')).toBeTruthy();
    expect(screen.getByTestId('pay')).toBeDisabled();
  });

  it('counts that did not load keep Pay off, say why, and reload', async () => {
    api.fail['/store-owner/access-status'] = fail(500, 'Server error');
    openSuki();
    expect(
      await screen.findByText('Your credit counts didn’t load'),
    ).toBeTruthy();
    expect(screen.getByTestId('pay')).toBeDisabled();
    delete api.fail['/store-owner/access-status'];
    fireEvent.press(screen.getByTestId('reload-access'));
    await waitFor(() => expect(screen.getByTestId('pay')).not.toBeDisabled());
  });

  it('a checkout that will not open keeps its message beside the waiting tag', async () => {
    POST.mockResolvedValue(ok({ data: purchase() }, 201));
    jest
      .mocked(openCheckout)
      .mockRejectedValue(new Error('Install the latest app, then try again.'));
    openSuki();
    await waitFor(() => expect(screen.getByTestId('pay')).not.toBeDisabled());
    api.purchases = [purchase()];
    fireEvent.press(screen.getByTestId('pay'));
    expect(
      await screen.findByText('Install the latest app, then try again.'),
    ).toBeTruthy();
    expect(await screen.findByTestId('wait-tag')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('a plan no longer on sale offers the rack', async () => {
    mount(<PlanScreen />, { id: '99' });
    expect(await screen.findByText('This card isn’t on sale now')).toBeTruthy();
    fireEvent.press(screen.getByText('Pick a card'));
    expect(router.replace).toHaveBeenCalledWith('/store-owner/credits');
  });
});

// --- One top-up -----------------------------------------------------------------------------------

describe('Top-up page', () => {
  const openTopUp = (via?: string) =>
    mount(<PurchaseScreen />, via ? { id: '18', via } : { id: '18' });

  it('reads the top-up once on open; after a return a waiting one is still being checked', async () => {
    openTopUp('return');
    expect(await screen.findByText('We’re still checking')).toBeTruthy();
    expect(gets('/store-owner/credit-purchases/{purchase}')).toBe(1);
    fireEvent.press(screen.getByTestId('check-again'));
    await waitFor(() =>
      expect(gets('/store-owner/credit-purchases/{purchase}')).toBe(2),
    );
    expect(openCheckout).not.toHaveBeenCalled();
  });

  it('after the tab was closed, a waiting top-up is not finished: Continue paying reopens the same checkout', async () => {
    jest.mocked(openCheckout).mockResolvedValue('returned');
    openTopUp('dismissed');
    expect(await screen.findByText('Payment not finished')).toBeTruthy();
    expect(
      screen.getByText(
        'We haven’t received a payment for this top-up yet. Pick up where you left off, or cancel it.',
      ),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('continue-paying'));
    await waitFor(() =>
      expect(router.setParams).toHaveBeenCalledWith({ via: 'return' }),
    );
    expect(openCheckout).toHaveBeenCalledWith(
      'https://checkout.paymongo.com/cs_18',
    );
    expect(POST).not.toHaveBeenCalled();
  });

  it('opened from its tag, a waiting top-up offers Continue paying and Cancel', async () => {
    openTopUp();
    expect(await screen.findByTestId('continue-paying')).toBeTruthy();
    expect(screen.getByTestId('cancel-topup')).toBeTruthy();
  });

  it('Cancel: a cancelled top-up goes back to the rack', async () => {
    POST.mockResolvedValue(ok({ data: purchase({ status: 'cancelled' }) }));
    openTopUp('dismissed');
    fireEvent.press(await screen.findByTestId('cancel-topup'));
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/store-owner/credits'),
    );
    expect(POST.mock.calls[0]![0]).toBe(
      '/store-owner/credit-purchases/{purchase}/cancel',
    );
  });

  it('Cancel: a top-up that was paid after all comes back as Success', async () => {
    POST.mockResolvedValue(
      ok({
        data: purchase({
          status: 'confirmed',
          checkout_url: null,
          confirmed_at: '2026-09-29T03:00:00Z',
          payment: { payment_method: 'gcash' },
        }),
      }),
    );
    openTopUp('dismissed');
    fireEvent.press(await screen.findByTestId('cancel-topup'));
    expect(await screen.findByText('Your credits are here')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('Cancel: 409 in progress shows the busy note and Check payment instead of Continue paying', async () => {
    POST.mockResolvedValue(
      fail(
        409,
        'A payment for this top-up is still in progress. Check it again in a moment.',
        'CREDIT_PAYMENT_IN_PROGRESS',
      ),
    );
    openTopUp('dismissed');
    fireEvent.press(await screen.findByTestId('cancel-topup'));
    expect(
      await screen.findByText('A payment is still going through'),
    ).toBeTruthy();
    expect(screen.queryByTestId('continue-paying')).toBeNull();
    fireEvent.press(screen.getByTestId('check-payment'));
    await waitFor(() =>
      expect(gets('/store-owner/credit-purchases/{purchase}')).toBe(2),
    );
  });

  it('Cancel: a top-up still starting, or checkout down, shows the server’s words', async () => {
    POST.mockResolvedValueOnce(
      fail(
        409,
        'This top-up is still starting. Check it again in a moment.',
        'CREDIT_PURCHASE_INVALID_TRANSITION',
      ),
    ).mockResolvedValueOnce(
      fail(
        503,
        'Credit checkout is not available right now. Try again in a few minutes.',
        'CREDIT_CHECKOUT_UNAVAILABLE',
      ),
    );
    openTopUp('dismissed');
    fireEvent.press(await screen.findByTestId('cancel-topup'));
    expect(
      await screen.findByText(
        'This top-up is still starting. Check it again in a moment.',
      ),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('cancel-topup'));
    expect(
      await screen.findByText(
        'Credit checkout is not available right now. Try again in a few minutes.',
      ),
    ).toBeTruthy();
  });

  it('Cancel: an unknown result re-reads the top-up and never resends', async () => {
    POST.mockRejectedValue(new TypeError('Network request failed'));
    openTopUp('dismissed');
    fireEvent.press(await screen.findByTestId('cancel-topup'));
    expect(
      await screen.findByText(
        'We couldn’t confirm the cancel. This top-up is being checked again.',
      ),
    ).toBeTruthy();
    await waitFor(() =>
      expect(gets('/store-owner/credit-purchases/{purchase}')).toBe(2),
    );
    expect(POST).toHaveBeenCalledTimes(1);
  });

  it('a closed checkout reads back cancelled: Closed, with Pick a card', async () => {
    api.purchase = purchase({ status: 'cancelled', checkout_url: null });
    openTopUp('return');
    expect(await screen.findByText('This top-up closed')).toBeTruthy();
    expect(screen.queryByText('Will be added')).toBeNull();
    fireEvent.press(screen.getByTestId('pick-card'));
    expect(router.replace).toHaveBeenCalledWith('/store-owner/credits');
  });

  it('confirmed: the slip, the new balance and Back to my store', async () => {
    api.purchase = purchase({
      status: 'confirmed',
      checkout_url: null,
      confirmed_at: '2026-09-29T03:00:00Z',
      payment: { payment_method: 'gcash' },
    });
    api.access = access({ available_credits: 41, credit_balance: 51 });
    openTopUp('return');
    expect(await screen.findByText('Your credits are here')).toBeTruthy();
    expect(screen.getByText('Paid by GCash')).toBeTruthy();
    expect(screen.getByText('Suki, 35 parcel credits')).toBeTruthy();
    expect(
      await screen.findByText(
        '10 more are set aside for accepted bookings. Balance 51.',
      ),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('back-to-store'));
    expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/store');
  });

  it('failed: checkout didn’t start, with the server’s reason; Try again opens that card', async () => {
    api.purchase = purchase({
      status: 'failed',
      checkout_url: null,
      rejection_reason: 'Checkout could not be started.',
    });
    openTopUp();
    expect(await screen.findByText('Checkout didn’t start')).toBeTruthy();
    expect(screen.getByText('Checkout could not be started.')).toBeTruthy();
    await waitFor(() => expect(gets('/credit-plans')).toBe(1));
    await act(async () => {});
    fireEvent.press(screen.getByTestId('try-again'));
    expect(router.replace).toHaveBeenCalledWith('/store-owner/credits/plans/2');
  });

  it('offline keeps what it knew and says nothing has failed', async () => {
    goOffline();
    openTopUp('return');
    expect(
      await screen.findByText(
        'We’ll check this payment when your connection is back. Nothing has failed.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('cancel-topup')).toBeNull();
  });

  it('a status the app has no page for is never shown as done', async () => {
    api.purchase = purchase({ status: 'mystery', checkout_url: null });
    openTopUp();
    expect(await screen.findByText('This top-up is on record')).toBeTruthy();
    expect(screen.queryByText('Your credits are here')).toBeNull();
  });

  it('picks the phase from the server status alone', () => {
    const p = purchase();
    const base = { fetching: false, online: true, via: undefined, busy: false };
    expect(phaseOf({ ...base, purchase: undefined })).toBe('checking');
    expect(phaseOf({ ...base, purchase: undefined, online: false })).toBe(
      'offline',
    );
    expect(phaseOf({ ...base, purchase: p as never, via: 'return' })).toBe(
      'still',
    );
    expect(phaseOf({ ...base, purchase: p as never })).toBe('not-finished');
    expect(phaseOf({ ...base, purchase: p as never, busy: true })).toBe('busy');
    expect(phaseOf({ ...base, purchase: p as never, fetching: true })).toBe(
      'checking',
    );
    expect(
      phaseOf({ ...base, purchase: { ...p, status: 'submitted' } as never }),
    ).toBe('other');
  });
});

// --- History and the explainer --------------------------------------------------------------------

describe('Credit purchases', () => {
  it('lists top-ups in their words; only rows with a page open one; the ledger keeps its signs', async () => {
    api.purchases = [
      purchase(),
      purchase({ id: 15, status: 'cancelled', plan_name: 'Bossing' }),
      purchase({
        id: 14,
        status: 'failed',
        rejection_reason: 'Checkout could not be started.',
      }),
      purchase({
        id: 6,
        status: 'confirmed',
        plan_name: 'Sakto',
        plan_code: 'sakto',
        confirmed_at: '2026-09-15T03:00:00Z',
        payment: { payment_method: 'maya' },
      }),
      purchase({ id: 3, status: 'submitted' }),
      purchase({ id: 2, status: 'rejected', rejection_reason: 'No match.' }),
    ];
    api.ledger = [
      {
        id: 1,
        entry_type: 'parcel_debit',
        delta: -1,
        booking_id: 1047,
        parcel_id: 3,
        occurred_at: '2026-09-20T03:00:00Z',
      },
      {
        id: 2,
        entry_type: 'welcome_credit',
        delta: 5,
        booking_id: null,
        parcel_id: null,
        occurred_at: '2026-09-01T03:00:00Z',
      },
    ];
    mount(<CreditHistoryScreen />);
    expect(await screen.findByText('Waiting for payment')).toBeTruthy();
    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.getByText('Failed')).toBeTruthy();
    expect(screen.getByText('Confirmed')).toBeTruthy();
    expect(screen.getByText('In review')).toBeTruthy();
    expect(screen.getByText('Not confirmed')).toBeTruthy();
    expect(screen.getByText('Purchase #6. Paid Sep 15 by Maya')).toBeTruthy();
    expect(
      screen.getByText('Purchase #14. Checkout could not be started.'),
    ).toBeTruthy();

    fireEvent.press(screen.getByTestId('purchase-18'));
    expect(router.push).toHaveBeenLastCalledWith(
      '/store-owner/credits/purchases/18',
    );
    fireEvent.press(screen.getByTestId('purchase-15'));
    expect(router.push).toHaveBeenCalledTimes(1);

    expect(await screen.findByText('-1')).toBeTruthy();
    expect(screen.getByText('+5')).toBeTruthy();
    expect(screen.getByText('Welcome credits')).toBeTruthy();
  });

  it('says so when there is nothing yet', async () => {
    mount(<CreditHistoryScreen />);
    expect(
      await screen.findByText('No top-ups yet. Cards you buy show here.'),
    ).toBeTruthy();
    expect(await screen.findByText('No credit changes yet.')).toBeTruthy();
  });

  it('explains how a credit follows each parcel', () => {
    mount(<HowCreditsWorkScreen />);
    expect(screen.getByText('A credit follows each parcel')).toBeTruthy();
    expect(screen.getByText('No expiry, no monthly reset')).toBeTruthy();
  });
});

describe('The return link', () => {
  it('opens the top-up as a return', () => {
    mount(<CreditReturnRoute />, { id: '42' });
    expect(jest.mocked(Redirect).mock.calls[0]![0]).toEqual({
      href: {
        pathname: '/store-owner/credits/purchases/[id]',
        params: { id: '42', via: 'return' },
      },
    });
  });

  it('on Android leaves a return to that link, and moves on itself only when the tab was closed', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      POST.mockResolvedValue(ok({ data: purchase() }, 201));
      jest.mocked(openCheckout).mockResolvedValue('returned');
      mount(<PlanScreen />, { id: '2' });
      await waitFor(() => expect(screen.getByTestId('pay')).not.toBeDisabled());
      fireEvent.press(screen.getByTestId('pay'));
      await waitFor(() => expect(openCheckout).toHaveBeenCalled());
      await act(async () => {});
      expect(router.replace).not.toHaveBeenCalled();
    } finally {
      Platform.OS = os;
    }
  });
});
