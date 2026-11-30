import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { pickImage } from '@/features/booking/booking-native';
import { getApiClient } from '@/lib/api-client';
import { useAlertStore } from '@/stores/alert-store';
import {
  ParcelBookingScreen,
  PickupScreen,
} from '@/features/store-owner/parcels/parcel-booking';
import { ParcelPhotoScreen } from '@/features/store-owner/parcels/parcel-photo-screen';
import { ReceiveScreen } from '@/features/store-owner/parcels/receive-screen';
import {
  ana,
  availability,
  dashboard,
  ella,
  fail,
  iris,
  LONG_NOTE,
  mia,
  ok,
  paolo,
  parcel,
} from '../test-fixtures/owner-parcels';

const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: unknown }) => {
    mockRedirect(href);
    return null;
  },
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    dismissTo: jest.fn(),
  },
  useLocalSearchParams: jest.fn(() => ({})),
  useNavigation: () => ({ addListener: () => () => undefined }),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: require('react').useEffect,
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ actor: 'store-owner', user: { name: 'Maria Reyes' } }),
}));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));
jest.mock('@/lib/private-image', () => ({
  privateImage: (path: string) => [{ uri: `https://api.test${path}` }],
  useAuthToken: () => 'token',
}));
jest.mock('@/features/booking/booking-native', () => ({
  ...jest.requireActual('@/features/booking/booking-native'),
  pickImage: jest.fn(),
  imageUpload: (asset: { uri: string }) => ({
    uri: asset.uri,
    name: 'parcel.jpg',
    type: 'image/jpeg',
  }),
}));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => jest.fn()), refresh: jest.fn() },
}));

type Row = ReturnType<typeof mia>;
type Reply = unknown | (() => unknown);
const answer = (reply: Reply) =>
  typeof reply === 'function' ? (reply as () => unknown)() : reply;
const api = {
  booking: mia() as Row,
  bookingReply: null as Reply,
  post: {} as Record<string, Reply>,
  GET: jest.fn(),
  POST: jest.fn(),
};

const RECEIVE = '/store-owner/bookings/{booking}/parcels/{parcel}/receive';
const PAY =
  '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/payment';
const PHOTO = '/store-owner/bookings/{booking}/parcels/{parcel}/receipt-photo';

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
  useAlertStore.setState({ message: '' });
  api.booking = mia();
  api.bookingReply = null;
  api.post = {};
  api.GET.mockImplementation(async (path: string) => {
    if (path === '/store-owner/bookings/{booking}')
      return api.bookingReply
        ? answer(api.bookingReply)
        : ok({ data: api.booking });
    if (path === '/store-owner/dashboard/summary')
      return ok({ data: dashboard() });
    if (path === '/store-owner/store/availability')
      return ok({ data: availability() });
    throw new Error(`Unexpected GET ${path}`);
  });
  api.POST.mockImplementation(async (path: string) => {
    if (!(path in api.post)) throw new Error(`Unexpected ${path}`);
    return answer(api.post[path]);
  });
  jest.mocked(getApiClient).mockReturnValue(api as never);
  jest.mocked(pickImage).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///photo-1.jpg' }],
  } as never);
});

function mount(
  ui: React.ReactElement,
  b: Row,
  params: Record<string, string> = {},
) {
  api.booking = b;
  jest
    .mocked(useLocalSearchParams)
    .mockReturnValue({ booking: String(b.id), ...params });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}
const posts = (path: string) => api.POST.mock.calls.filter(([p]) => p === path);
const keyOf = (call: unknown[] | undefined) =>
  (call?.[1] as { params: { header: { 'Idempotency-Key': string } } }).params
    .header['Idempotency-Key'];
const goOffline = () =>
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    (listener as (s: { isConnected: boolean }) => void)({ isConnected: false });
    return jest.fn();
  });
const received = (b: Row, id: number, extra: Record<string, unknown> = {}) => ({
  ...b,
  parcels: b.parcels.map((p) =>
    p.id === id
      ? {
          ...p,
          status: 'received',
          received_at: '2026-09-28T02:45:00Z',
          ...extra,
        }
      : p,
  ),
});

// --- booking detail ---------------------------------------------------------------------------

describe('booking detail', () => {
  it('not-arrived: who, the space hold, the shelf, the note, and each parcel’s next step', async () => {
    mount(<ParcelBookingScreen />, mia());
    expect(await screen.findByText('Both on the way')).toBeOnTheScreen();
    expect(screen.getByText('Mia T.')).toBeOnTheScreen();
    expect(screen.getByText('Space held until')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Your shelf: 0 of 2 at your store'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Urgent instructions')).toBeOnTheScreen();
    expect(screen.getByText(LONG_NOTE)).toBeOnTheScreen();
    expect(
      screen.getByText('Brown paper mailer, soft package.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('No parcel note from Mia')).toBeOnTheScreen();
    expect(
      screen.getByText('Have ₱650.00 ready for the courier'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Funded by Mia, by GCash.')).toBeOnTheScreen();
    expect(screen.getByText('₱650.00, you pay the courier')).toBeOnTheScreen();
    expect(screen.getAllByText('Awaiting arrival')).toHaveLength(2);
    fireEvent.press(screen.getByRole('button', { name: 'Receive parcel 2' }));
    expect(router.push).toHaveBeenCalledWith(
      '/store-owner/parcels/1045/receive/52',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Receive parcel 1' }));
    expect(router.push).toHaveBeenLastCalledWith(
      '/store-owner/parcels/1045/receive/51',
    );
    // Receiving lives on each box: no bar asks for it while nothing is held.
    expect(
      screen.queryByRole('button', { name: 'Scan a parcel pickup QR' }),
    ).toBeNull();
  });

  it('a long note clamps by measured lines and opens the sheet; a short one does not', async () => {
    mount(<ParcelBookingScreen />, mia());
    const note = await screen.findByText(LONG_NOTE);
    expect(screen.queryByRole('button', { name: /Read full/ })).toBeNull();
    fireEvent(note, 'textLayout', {
      nativeEvent: { lines: [{}, {}, {}, {}, {}] },
    });
    fireEvent.press(
      screen.getByRole('button', { name: 'Read full urgent instructions' }),
    );
    expect(
      screen.getByText('Urgent instructions from Mia T.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('#1045, applies to every parcel'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    const short = screen.getByText('Brown paper mailer, soft package.');
    fireEvent(short, 'textLayout', { nativeEvent: { lines: [{}] } });
    expect(
      screen.queryByRole('button', { name: 'Read full parcel note' }),
    ).toBeNull();
  });

  it('partial: a held parcel opens its receipt, and the bar warns before a mixed scan', async () => {
    mount(<ParcelBookingScreen />, received(mia(), 51));
    expect(
      await screen.findByLabelText('Your shelf: 1 of 2 at your store'),
    ).toBeOnTheScreen();
    expect(screen.getAllByText('Received').length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/^At your store since /)).toBeOnTheScreen();
    expect(screen.getByText('Parcel 2 coming')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'View parcel 1 receipt' }),
    );
    expect(router.push).toHaveBeenCalledWith(
      '/store-owner/parcels/1045/parcel/51',
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Scan a parcel pickup QR' }),
    );
    expect(router.push).toHaveBeenLastCalledWith(
      '/store-owner/parcels/1045/pickup',
    );
  });

  it('parcel-received-two: Ella’s courier window and 2 of 3, COD parcel 1 already paid', async () => {
    mount(<ParcelBookingScreen />, ella());
    expect(
      await screen.findByLabelText('Your shelf: 2 of 3 at your store'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Courier window: /)).toBeOnTheScreen();
    expect(screen.getByText('₱650.00, courier paid')).toBeOnTheScreen();
    expect(screen.getByText('Booking note')).toBeOnTheScreen();
    expect(screen.getByText('Parcel 3 coming')).toBeOnTheScreen();
  });

  it('not-arrived-ella: three arriving parcels, each with its own receive step', async () => {
    const b = ella({
      parcels: ella().parcels.map((p) => ({
        ...p,
        status: 'pending',
        received_at: null,
        courier_settlement: undefined,
      })),
    });
    mount(<ParcelBookingScreen />, {
      ...b,
      parcel_summary: {
        total: 3,
        pending: 3,
        received: 0,
        claimed: 0,
        expired: 0,
      },
    });
    expect(
      await screen.findByLabelText('Your shelf: 0 of 3 at your store'),
    ).toBeOnTheScreen();
    expect(screen.getByText('All 3 on the way')).toBeOnTheScreen();
    for (const n of [1, 2, 3])
      expect(
        screen.getByRole('button', { name: `Receive parcel ${n}` }),
      ).toBeOnTheScreen();
  });

  it('bulk-ready: all at your store, the last receipt time, and the scan opens the camera', async () => {
    mount(<ParcelBookingScreen />, ana());
    expect(await screen.findByText('Ready for pickup')).toBeOnTheScreen();
    expect(screen.getByText(/All 3 at your store/)).toBeOnTheScreen();
    expect(screen.getByText('Last parcel received')).toBeOnTheScreen();
    expect(screen.getByText('No booking note from Ana')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Scan a parcel pickup QR' }),
    );
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/store-owner/scan/camera',
      params: { mode: 'claim' },
    });
  });

  it('offline: keeps the record, adds the band’s freshness, and blocks receiving', async () => {
    goOffline();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    client.setQueryData(['store-owner', 'bookings', 1045], mia());
    jest.mocked(useLocalSearchParams).mockReturnValue({ booking: '1045' });
    render(
      <QueryClientProvider client={client}>
        <ParcelBookingScreen />
      </QueryClientProvider>,
    );
    // The strip under the awning says how old the page is and what waits for a connection.
    expect(
      await screen.findByText(/Receiving and releasing needs a connection\./),
    ).toBeOnTheScreen();
    expect(screen.getByText(/^as of /)).toBeOnTheScreen();
  });

  it('couldn’t load: the server’s words and a refresh', async () => {
    api.bookingReply = fail(404, 'Booking not found.');
    mount(<ParcelBookingScreen />, mia());
    expect(
      await screen.findByText(
        'We couldn’t find this. It may have been removed.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Refresh booking' }),
    ).toBeOnTheScreen();
  });
});

// --- receive ----------------------------------------------------------------------------------

const openReceive = (b: Row, parcelId: number) =>
  mount(<ReceiveScreen />, b, { parcel: String(parcelId) });

describe('receive', () => {
  it('capture: nothing pre-ticked, and the button says why it waits', async () => {
    openReceive(mia(), 51);
    expect(
      await screen.findByText('Take a photo of the parcel first.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Receive parcel 1')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Mark parcel received' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('checkbox', {
        name: 'The label shows JT104501.',
      }),
    ).not.toBeChecked();
  });

  it('photo-added → received: one call with its key, then the server’s answer', async () => {
    api.post[RECEIVE] = () => {
      api.booking = received(mia(), 51, { receipt_photo_available: true });
      return ok({ data: api.booking });
    };
    openReceive(mia(), 51);
    fireEvent.press(
      await screen.findByRole('button', { name: /^Take a photo/ }),
    );
    expect(await screen.findByText('Photo attached')).toBeOnTheScreen();
    expect(
      screen.getByText('Tick the box after checking the label.'),
    ).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'The label shows JT104501.',
      }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Mark parcel received' }),
    );
    expect(
      await screen.findByText('Parcel 1 is on your shelf'),
    ).toBeOnTheScreen();
    expect(posts(RECEIVE)).toHaveLength(1);
    expect(keyOf(posts(RECEIVE)[0])).toMatch(/^owner-parcel-receive-/);
    expect(screen.getByText('1 of 2')).toBeOnTheScreen();
    expect(await screen.findByText('17')).toBeOnTheScreen();
    expect(await screen.findByText('free of 20')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Back to booking' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/parcels/1045');
  });

  it.each([
    ['BOOKING_RESPONSE_EXPIRED', 'The parcel reservation has expired.'],
    [
      'PARCEL_CREDITS_EXHAUSTED',
      'The store does not have enough parcel credits for this reservation.',
    ],
    ['COURIER_SETTLEMENT_REQUIRED', 'The parcel is not eligible for receipt.'],
  ])(
    'refused (%s): the server’s words, verbatim, and nothing received',
    async (code, message) => {
      api.post[RECEIVE] = fail(409, message, code);
      openReceive(mia(), 51);
      fireEvent.press(
        await screen.findByRole('button', { name: /^Take a photo/ }),
      );
      await screen.findByText('Photo attached');
      fireEvent.press(
        screen.getByRole('checkbox', {
          name: 'The label shows JT104501.',
        }),
      );
      fireEvent.press(
        screen.getByRole('button', { name: 'Mark parcel received' }),
      );
      expect(
        await screen.findByText('This parcel can’t be received'),
      ).toBeOnTheScreen();
      expect(screen.getByText(message)).toBeOnTheScreen();
      expect(screen.queryByText('Parcel 1 is on your shelf')).toBeNull();
    },
  );

  it('unknown result: re-reads the booking instead of sending again, then shows what landed', async () => {
    api.post[RECEIVE] = fail(503, 'Service unavailable');
    openReceive(mia(), 51);
    fireEvent.press(
      await screen.findByRole('button', { name: /^Take a photo/ }),
    );
    await screen.findByText('Photo attached');
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'The label shows JT104501.',
      }),
    );
    api.bookingReply = () => ok({ data: received(mia(), 51) });
    fireEvent.press(
      screen.getByRole('button', { name: 'Mark parcel received' }),
    );
    expect(
      await screen.findByText('Parcel 1 is on your shelf'),
    ).toBeOnTheScreen();
    // Never retried on its own: one submission, then a status read.
    expect(posts(RECEIVE)).toHaveLength(1);
  });

  it('unknown and unchanged: says so, and a second press replays the same key', async () => {
    api.post[RECEIVE] = fail(0, 'Connection interrupted.');
    openReceive(mia(), 51);
    fireEvent.press(
      await screen.findByRole('button', { name: /^Take a photo/ }),
    );
    await screen.findByText('Photo attached');
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'The label shows JT104501.',
      }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Mark parcel received' }),
    );
    expect(
      await screen.findByText(
        'AbotSari has no record of it. Nothing changed, so you can try again.',
      ),
    ).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Mark parcel received' }),
    );
    await waitFor(() => expect(posts(RECEIVE)).toHaveLength(2));
    expect(keyOf(posts(RECEIVE)[1])).toBe(keyOf(posts(RECEIVE)[0]));
  });

  it('parcel-camera-retake: the old photo stays until a new one replaces it, as a new request', async () => {
    api.post[RECEIVE] = fail(0, 'Connection interrupted.');
    openReceive(mia(), 51);
    fireEvent.press(
      await screen.findByRole('button', { name: /^Take a photo/ }),
    );
    await screen.findByText('Photo attached');
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'The label shows JT104501.',
      }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Mark parcel received' }),
    );
    await screen.findByText(/AbotSari has no record of it/);
    fireEvent.press(screen.getByRole('button', { name: 'Retake' }));
    expect(screen.getByText('Replacing this photo')).toBeOnTheScreen();
    expect(screen.getByText('Current photo')).toBeOnTheScreen();
    expect(screen.getByText(/Retaking the photo/)).toBeOnTheScreen();
    jest.mocked(pickImage).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///photo-2.jpg' }],
    } as never);
    fireEvent.press(screen.getByRole('button', { name: 'Take new photo' }));
    expect(await screen.findByText('Photo attached')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Mark parcel received' }),
    );
    await waitFor(() => expect(posts(RECEIVE)).toHaveLength(2));
    expect(keyOf(posts(RECEIVE)[1])).not.toBe(keyOf(posts(RECEIVE)[0]));
  });

  it('parcel-photo-failed: a refused photo file is not a receipt; retry or report', async () => {
    api.post[RECEIVE] = fail(422, 'The given data was invalid.', undefined, {
      receipt_photo: ['The receipt photo must be at least 320 by 240 pixels.'],
    });
    openReceive(mia(), 51);
    fireEvent.press(
      await screen.findByRole('button', { name: /^Take a photo/ }),
    );
    await screen.findByText('Photo attached');
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'The label shows JT104501.',
      }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Mark parcel received' }),
    );
    expect(
      await screen.findByText('The photo didn’t upload'),
    ).toBeOnTheScreen();
    // The report link was removed: no way to file a parcel issue from the app.
    expect(
      screen.queryByText('Something wrong with this parcel? Report it'),
    ).toBeNull();
    expect(
      screen.getByText('The receipt photo must be at least 320 by 240 pixels.'),
    ).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Try the photo again' }),
    );
    expect(
      await screen.findByRole('button', { name: /^Take a photo/ }),
    ).toBeOnTheScreen();
  });

  it('a camera that is off says so and offers the gallery', async () => {
    jest
      .mocked(pickImage)
      .mockRejectedValueOnce(new Error('Camera access is off.'));
    openReceive(mia(), 51);
    fireEvent.press(
      await screen.findByRole('button', { name: /^Take a photo/ }),
    );
    expect(await screen.findByText('Camera access is off.')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Choose from gallery' }),
    );
    expect(await screen.findByText('Photo attached')).toBeOnTheScreen();
    expect(pickImage).toHaveBeenLastCalledWith('library');
  });
});

// --- COD: the courier payment comes first, as its own call ------------------------------------

describe('cod', () => {
  const paid = () =>
    mia({
      parcels: mia().parcels.map((p) =>
        p.id === 52
          ? {
              ...p,
              courier_settlement: {
                id: 3,
                parcel_id: 52,
                status: 'paid',
                funding_source: 'prefunded_digital',
                expected_cod_amount: '650.00',
                actual_cod_amount: '650.00',
                paid_at: '2026-09-28T03:20:00Z',
              },
            }
          : p,
      ),
    });

  it('cod-receive: pay first, checks never pre-ticked, and receipt waits for the payment', async () => {
    openReceive(mia(), 52);
    expect(
      await screen.findByText('Pay the SPX courier first'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Courier COD amount')).toBeOnTheScreen();
    expect(
      screen.getByText('Record the courier payment first.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Record courier payment' }),
    ).toBeDisabled();
    const tick = screen.getByRole('checkbox', {
      name: 'I paid ₱650.00 to the courier.',
    });
    expect(tick).not.toBeChecked();
    expect(tick).toBeDisabled();
    fireEvent.changeText(
      screen.getByLabelText('Amount you paid the courier'),
      '600',
    );
    expect(
      screen.getByText(/That differs from the ₱650.00 COD/),
    ).toBeOnTheScreen();
  });

  it('cod-photo: records the payment with its key, then shows the receipt stub', async () => {
    api.post[PAY] = () => {
      api.booking = paid();
      return ok({ data: paid().parcels[1]!.courier_settlement });
    };
    openReceive(mia(), 52);
    fireEvent.changeText(
      await screen.findByLabelText('Amount you paid the courier'),
      '650',
    );
    fireEvent.press(
      screen.getByRole('checkbox', { name: 'I paid ₱650.00 to the courier.' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Record courier payment' }),
    );
    expect(await screen.findByText('Courier payment')).toBeOnTheScreen();
    expect(screen.getByText('Paid from your drawer')).toBeOnTheScreen();
    expect(screen.getByText('₱650.00, courier paid')).toBeOnTheScreen();
    expect(posts(PAY)).toHaveLength(1);
    const call = posts(PAY)[0]![1] as { body: { actual_cod_amount: number } };
    expect(call.body.actual_cod_amount).toBe(650);
    expect(keyOf(posts(PAY)[0])).toMatch(/^owner-courier-payment-/);
    expect(
      screen.getByText('Take a photo of the parcel first.'),
    ).toBeOnTheScreen();
  });

  it('cod refused: the server’s words, and nothing marked paid', async () => {
    api.post[PAY] = fail(
      409,
      'Courier payment cannot be recorded in the current state.',
      'COURIER_SETTLEMENT_INVALID_TRANSITION',
    );
    openReceive(mia(), 52);
    fireEvent.changeText(
      await screen.findByLabelText('Amount you paid the courier'),
      '650',
    );
    fireEvent.press(
      screen.getByRole('checkbox', { name: 'I paid ₱650.00 to the courier.' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Record courier payment' }),
    );
    expect(
      await screen.findByText('Courier payment wasn’t recorded'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Courier payment cannot be recorded in the current state.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Paid from your drawer')).toBeNull();
  });

  it('cod unknown: re-reads the booking and finds the payment landed', async () => {
    api.post[PAY] = fail(504, 'Gateway timeout');
    openReceive(mia(), 52);
    fireEvent.changeText(
      await screen.findByLabelText('Amount you paid the courier'),
      '650',
    );
    fireEvent.press(
      screen.getByRole('checkbox', { name: 'I paid ₱650.00 to the courier.' }),
    );
    api.bookingReply = () => ok({ data: paid() });
    fireEvent.press(
      screen.getByRole('button', { name: 'Record courier payment' }),
    );
    expect(await screen.findByText('Paid from your drawer')).toBeOnTheScreen();
    expect(posts(PAY)).toHaveLength(1);
  });

  it('parcel-credits-used: a received COD parcel shows the paid COD and the space it takes', async () => {
    api.post[RECEIVE] = () => ok({ data: received(paid(), 52) });
    openReceive(paid(), 52);
    fireEvent.press(
      await screen.findByRole('button', { name: /^Take a photo/ }),
    );
    await screen.findByText('Photo attached');
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'The label shows SP1045002.',
      }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Mark parcel received' }),
    );
    expect(
      await screen.findByText('Parcel 2 is on your shelf'),
    ).toBeOnTheScreen();
    expect(screen.getByText('₱650.00, courier paid')).toBeOnTheScreen();
    expect(await screen.findByText('Credits left')).toBeOnTheScreen();
  });
});

// --- the received parcel: photo-collapsed / photo-expanded ------------------------------------

describe('received parcel', () => {
  const openPhoto = (b: Row, parcelId: number) =>
    mount(<ParcelPhotoScreen />, b, { parcel: String(parcelId) });

  it('photo-collapsed → photo-expanded: the private photo, the warning, and the scan', async () => {
    openPhoto(paolo(), 11);
    expect(
      await screen.findByLabelText(/^At your store since /),
    ).toBeOnTheScreen();
    expect(screen.getByText('Ready for pickup')).toBeOnTheScreen();
    expect(
      screen.getByText('Shoe box inside a black plastic bag.'),
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText('Receipt photo of parcel 1')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Receipt photo' }));
    expect(
      screen.getByLabelText('Receipt photo of parcel 1').props.source,
    ).toEqual([
      {
        uri: 'https://api.test/store-owner/bookings/1041/parcels/11/receipt-photo?v=0',
      },
    ]);
    expect(
      screen.getByText('Replacing swaps the receipt evidence for this parcel.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Scan pickup QR' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/store-owner/scan/camera',
      params: { mode: 'claim' },
    });
  });

  it('retake or replace photo: sends the new photo with its key and confirms it on the page', async () => {
    api.post[PHOTO] = ok({ data: paolo() });
    openPhoto(paolo(), 11);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Receipt photo' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Retake or replace photo' }),
    );
    fireEvent.press(
      await screen.findByRole('button', { name: 'Save new photo' }),
    );
    expect(
      await screen.findByText('The new photo is saved with the receipt.'),
    ).toBeOnTheScreen();
    expect(posts(PHOTO)).toHaveLength(1);
    expect(keyOf(posts(PHOTO)[0])).toMatch(/^owner-receipt-photo-/);
  });

  it('replace refused: the server’s words', async () => {
    api.post[PHOTO] = fail(
      409,
      'The receipt photo may only be replaced while the parcel is received.',
      'PARCEL_PHOTO_REPLACEMENT_CLOSED',
    );
    openPhoto(paolo(), 11);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Receipt photo' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Retake or replace photo' }),
    );
    fireEvent.press(
      await screen.findByRole('button', { name: 'Save new photo' }),
    );
    expect(
      await screen.findByText('The photo wasn’t replaced'),
    ).toBeOnTheScreen();
  });

  it('replace unknown: never resent on its own, and says a resend is safe', async () => {
    api.post[PHOTO] = fail(0, 'Connection interrupted.');
    openPhoto(paolo(), 11);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Receipt photo' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Retake or replace photo' }),
    );
    fireEvent.press(
      await screen.findByRole('button', { name: 'Save new photo' }),
    );
    expect(
      await screen.findByText(/Sending it again is safe/),
    ).toBeOnTheScreen();
    expect(posts(PHOTO)).toHaveLength(1);
  });
});

// --- bulk-release-blocked, history-detail -----------------------------------------------------

it('bulk-release-blocked: names what hasn’t arrived, then scans or goes back', async () => {
  mount(<PickupScreen />, ella());
  expect(
    await screen.findByText('Hand over the 2 on your shelf'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Parcel 3 is still on the way. Each parcel is released with its own QR, so Ella can claim parcels 1 and 2 now.',
    ),
  ).toBeOnTheScreen();
  fireEvent.press(
    screen.getByRole('button', { name: 'Scan a parcel pickup QR' }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/store-owner/scan/camera',
    params: { mode: 'claim' },
  });
  fireEvent.press(screen.getByRole('button', { name: 'Back to booking' }));
  expect(router.back).toHaveBeenCalled();
});

it('bulk-release-blocked no longer applies once nothing is arriving: straight to the scanner', async () => {
  mount(<PickupScreen />, ana());
  await waitFor(() =>
    expect(mockRedirect).toHaveBeenCalledWith({
      pathname: '/store-owner/scan/camera',
      params: { mode: 'claim' },
    }),
  );
});

it('history-detail: the dated record from the booking’s own times, and fees apart from COD', async () => {
  mount(<ParcelBookingScreen />, iris());
  expect(await screen.findByText('Booking record')).toBeOnTheScreen();
  expect(screen.getByText('Your earnings')).toBeOnTheScreen();
  expect(screen.getByText('Booking accepted')).toBeOnTheScreen();
  expect(screen.getByText('Payment confirmed')).toBeOnTheScreen();
  expect(screen.getByText('Courier paid')).toBeOnTheScreen();
  expect(screen.getByText('Parcel 1, QR verified')).toBeOnTheScreen();
  // The turn band and the record's last row both say it.
  expect(screen.getAllByText('Booking completed')).toHaveLength(2);
  expect(screen.getByText('Total earned fees')).toBeOnTheScreen();
  expect(screen.getByText('₱88.00')).toBeOnTheScreen();
  expect(screen.getByText('₱75.00')).toBeOnTheScreen();
  expect(screen.getByText('₱13.00')).toBeOnTheScreen();
  expect(
    screen.getByText(
      '₱650.00 COD amount passed to the courier. It isn’t part of your earnings.',
    ),
  ).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'View earnings record' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/store-owner/earnings/records/[id]',
    params: { id: '1047' },
  });
  fireEvent.press(screen.getByRole('button', { name: 'Back to history' }));
  expect(router.back).toHaveBeenCalled();
});

it('a booking that is not active yet sends the owner to the booking itself', async () => {
  mount(<ParcelBookingScreen />, mia({ status: 'payment_required' }));
  fireEvent.press(await screen.findByRole('button', { name: 'Open booking' }));
  expect(router.replace).toHaveBeenCalledWith('/store-owner/booking/1045');
  await act(async () => undefined);
});

it('a parcel that is not on the booking says so', async () => {
  openReceive(mia({ parcels: [parcel(51, 1)] }), 999);
  expect(
    await screen.findByText('This parcel isn’t on this booking'),
  ).toBeOnTheScreen();
});

it('an unknown receipt that re-reads as expired never claims the parcel is at the store', async () => {
  api.post[RECEIVE] = fail(503, 'Service unavailable');
  openReceive(mia(), 51);
  fireEvent.press(await screen.findByRole('button', { name: /^Take a photo/ }));
  await screen.findByText('Photo attached');
  fireEvent.press(
    screen.getByRole('checkbox', {
      name: 'The label shows JT104501.',
    }),
  );
  api.bookingReply = () =>
    ok({
      data: {
        ...mia(),
        parcels: mia().parcels.map((p) =>
          p.id === 51 ? { ...p, status: 'expired' } : p,
        ),
      },
    });
  fireEvent.press(screen.getByRole('button', { name: 'Mark parcel received' }));
  expect(
    await screen.findByText('Parcel 1 can’t be received'),
  ).toBeOnTheScreen();
  expect(screen.getByText('Expired')).toBeOnTheScreen();
  expect(screen.queryByText('Parcel 1 is on your shelf')).toBeNull();
});
