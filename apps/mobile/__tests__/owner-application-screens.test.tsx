import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { AppState } from 'react-native';
import { Redirect, router } from 'expo-router';
import { getApiClient } from '@/lib/api-client';
import { ApplicationHome } from '@/features/store-owner/application-home';
import { ApplicationDocumentsScreen } from '@/features/store-owner/application-documents-screen';
import { ApplicationReviewScreen } from '@/features/store-owner/application-review-screen';
import { useAlertStore } from '@/stores/alert-store';
import { useDecisionStore } from '@/stores/decision-store';
import { usePinPickerStore } from '@/stores/pin-picker-store';
import { ApplicationDetailsScreen } from '@/features/store-owner/application-details-screen';
import { SetupScreen } from '@/features/store-owner/approved-screens';
import { SetupEditorScreen } from '@/features/store-owner/setup-editor-screen';

jest.mock('expo-router', () => ({
  Redirect: jest.fn(() => null),
  router: {
    push: jest.fn(),
    dismissTo: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useLocalSearchParams: () => ({ section: mockSection }),
}));
let mockSection = 'hours';
// The Android clock dialog: each test answers it with the time it wants picked.
const mockOpen = jest.fn();
jest.mock('@/features/booking/booking-native', () => ({
  ...jest.requireActual('@/features/booking/booking-native'),
  loadBookingDateTimePicker: async () => ({ open: mockOpen }),
}));
/** Presses a time button and answers the clock dialog with `hour`:`minute`. */
async function pickTime(name: string, hour: number, minute: number) {
  mockOpen.mockImplementationOnce(
    ({
      onValueChange,
    }: {
      onValueChange: (event: object, date: Date) => void;
    }) => {
      const date = new Date();
      date.setHours(hour, minute, 0, 0);
      onValueChange({ type: 'set' }, date);
    },
  );
  fireEvent.press(
    screen.getByRole('button', { name: new RegExp(`^${name}, `) }),
  );
  await waitFor(() => expect(mockOpen).toHaveBeenCalled());
}
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ actor: 'store-owner', user: { name: 'Maria Reyes' } }),
}));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));
jest.mock('@/lib/auth-token', () => ({
  getAuthToken: () => Promise.resolve('token'),
}));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });

const doc = (type: string, over: Record<string, unknown> = {}) => ({
  id: type.length,
  document_type: type,
  review_status: 'pending',
  review_reason: null,
  expires_on: null,
  original_name: `${type}.jpg`,
  mime_type: 'image/jpeg',
  size_bytes: 10,
  checksum_sha256: null,
  uploaded_at: '2026-09-27T01:00:00Z',
  ...over,
});
const TYPES = [
  'business_permit',
  'government_id',
  'barangay_clearance',
  'store_photo',
];
const application = (over: Record<string, unknown> = {}) => ({
  id: 1,
  name: 'Tindahan ni Aling Nena',
  address: '12 Mabini Street',
  barangay: 'San Roque',
  city: 'Quezon City',
  latitude: 14.65,
  longitude: 121.1,
  description: null,
  status: 'draft',
  remarks: null,
  submitted_at: null,
  reviewed_at: null,
  required_document_types: TYPES,
  missing_document_types: ['business_permit', 'barangay_clearance'],
  documents: [doc('government_id'), doc('store_photo')],
  allowed_actions: ['update', 'upload_document', 'delete_document', 'submit'],
  welcome_credits: 7,
  ...over,
});

let current: ReturnType<typeof application>;
const POST = jest.fn();
const PATCH = jest.fn();
const storeSettings = (over: Record<string, unknown> = {}) => ({
  small_parcel_fee: '15.00',
  medium_parcel_fee: '25.00',
  max_parcel_capacity: 10,
  current_parcel_count: 0,
  reserved_parcel_count: 0,
  deferred_cod_enabled: true,
  max_deferred_cod_amount: '1500.00',
  deferred_cod_premium_rate: '2.50',
  digital_cod_prefunding_enabled: false,
  cod_conversion_enabled: false,
  cod_conversion_rate: '0.00',
  max_digital_cod_amount: '0.00',
  mixed_cod_funding_enabled: false,
  operating_hours: [] as unknown[],
  payment_methods: [
    {
      method: 'cash',
      is_enabled: true,
      account_identifier: null,
      instructions: null,
    },
  ],
  ...over,
});
let settings = storeSettings();
function serve(app: ReturnType<typeof application>) {
  current = app;
  jest.mocked(getApiClient).mockReturnValue({
    GET: jest.fn(async (path: string) => {
      if (path === '/store-owner/store-application')
        return ok({ data: current });
      if (path === '/store-owner/store/settings') return ok({ data: settings });
      if (path === '/me')
        return ok({
          data: { store_owner_profile: { id: 1, welcome_credits: 7 } },
        });
      throw new Error(`Unexpected ${path}`);
    }),
    POST,
    PATCH,
  } as never);
}

function mount(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSection = 'hours';
  settings = storeSettings();
  useAlertStore.setState({ message: '' });
  (AppState as unknown as { currentState: string }).currentState = 'active';
});

it('continues a draft at its first gap, counting documents from the server', async () => {
  serve(application());
  mount(<ApplicationHome />);
  expect(
    await screen.findByText('Pick up where you left off.'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Your store application is saved as a draft. Add 2 more photos, then send it for review.',
    ),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText('Step 2 of 4: Documents')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Continue application' }));
  expect(router.push).toHaveBeenCalledWith(
    '/store-owner/application/documents',
  );
});

it('shows the review timeline from submitted_at, with no edit actions', async () => {
  serve(
    application({
      status: 'pending_review',
      submitted_at: '2026-09-28T02:30:00Z',
      allowed_actions: ['withdraw'],
    }),
  );
  mount(<ApplicationHome />);
  expect(
    await screen.findByText('Your store is under review.'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Submitted 28 Sep, 10:30 AM. We’ll let you know when there’s an update.',
    ),
  ).toBeOnTheScreen();
  // The door under the awning says what the store is waiting for, in words.
  expect(screen.getByLabelText('Soon, In review')).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'View submitted details' }),
  ).toBeOnTheScreen();
});

it('shows the reviewer note verbatim and names the rejected document', async () => {
  serve(
    application({
      status: 'changes_requested',
      remarks: 'The barangay clearance is unreadable.',
      documents: [
        doc('barangay_clearance', {
          review_status: 'rejected',
          review_reason: 'Too blurry to read.',
        }),
      ],
    }),
  );
  mount(<ApplicationHome />);
  expect(
    await screen.findByLabelText(
      'Retake 1 photo, then send it again. Your turn · Changes requested',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('“The barangay clearance is unreadable.”'),
  ).toBeOnTheScreen();
  expect(screen.getByText('barangay_clearance.jpg')).toBeOnTheScreen();
  expect(screen.getByText('Too blurry to read.')).toBeOnTheScreen();
  expect(screen.getByText('Rejected')).toBeOnTheScreen();
});

it('does not guess at a status it has no design for', async () => {
  serve(application({ status: 'inactive', allowed_actions: [] }));
  mount(<ApplicationHome />);
  expect(
    await screen.findByText("Your application status can't be shown"),
  ).toBeOnTheScreen();
});

it('holds Review until every document is in, and says why', async () => {
  serve(application());
  mount(<ApplicationDocumentsScreen />);
  expect(
    await screen.findByText('Add 2 more photos to continue.'),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Review application' }),
  ).toBeDisabled();
  // The sampayan pegs only what the server has: two of the four papers.
  expect(
    screen.getByLabelText('2 of 4 document photos added'),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Take photo of Business permit' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Remove Government-issued ID' }),
  ).toBeOnTheScreen();
});

// React Native's Android Image drops `headers` from a single source object, so the photo was
// requested without the token, refused, and the tile stayed empty.
it('requests each added photo with the bearer token, in the array form Android sends', async () => {
  serve(application());
  mount(<ApplicationDocumentsScreen />);
  const photo = await screen.findByLabelText(
    'Photo of your Government-issued ID',
  );
  expect(photo.props.source).toEqual([
    expect.objectContaining({
      uri: expect.stringMatching(/\/store-application\/documents\/13$/),
      headers: { Authorization: 'Bearer token' },
    }),
  ]);
});

it('is read-only once submit is no longer offered', async () => {
  serve(
    application({
      status: 'pending_review',
      submitted_at: '2026-09-28T02:30:00Z',
      missing_document_types: [],
      allowed_actions: ['withdraw'],
    }),
  );
  mount(<ApplicationReviewScreen />);
  expect(
    await screen.findByText('Your submitted application'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('Submitted 28 Sep, 10:30 AM. In review.'),
  ).toBeOnTheScreen();
  expect(
    screen.queryByRole('button', { name: 'Submit for review' }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'Edit store details' }),
  ).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Withdraw application' }),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText('Locked while in review')).toBeOnTheScreen();
});

it('re-reads the application after an unconfirmed submit and never resends it by itself', async () => {
  serve(application({ missing_document_types: [] }));
  POST.mockRejectedValueOnce(new Error('Network request failed'));
  mount(<ApplicationReviewScreen />);
  fireEvent.press(
    await screen.findByRole('button', { name: 'Submit for review' }),
  );
  await waitFor(() =>
    expect(useAlertStore.getState().message).toContain(
      'may not have been submitted',
    ),
  );
  expect(POST).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).not.toHaveBeenCalled();
});

it('treats an unconfirmed submit as done when the re-read shows it in review', async () => {
  serve(application({ missing_document_types: [] }));
  POST.mockImplementationOnce(async () => {
    current = application({
      status: 'pending_review',
      missing_document_types: [],
      allowed_actions: ['withdraw'],
    });
    throw new Error('Network request failed');
  });
  mount(<ApplicationReviewScreen />);
  fireEvent.press(
    await screen.findByRole('button', { name: 'Submit for review' }),
  );
  await waitFor(() =>
    expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/home'),
  );
  expect(POST).toHaveBeenCalledTimes(1);
});

it('offers withdraw only while the server allows it, and asks before sending it', async () => {
  serve(
    application({
      status: 'pending_review',
      submitted_at: '2026-09-28T02:30:00Z',
      missing_document_types: [],
      allowed_actions: ['withdraw'],
    }),
  );
  POST.mockResolvedValueOnce(
    ok({ data: application({ status: 'draft', missing_document_types: [] }) }),
  );
  mount(<ApplicationHome />);
  fireEvent.press(
    await screen.findByRole('button', { name: 'Withdraw application' }),
  );
  expect(POST).not.toHaveBeenCalled();
  useDecisionStore.getState().decision!.onConfirm();
  await waitFor(() =>
    expect(POST).toHaveBeenCalledWith(
      '/store-owner/store-application/withdraw',
      expect.objectContaining({
        params: { header: { 'Idempotency-Key': expect.any(String) } },
      }),
    ),
  );
});

it('hides withdraw when the server does not offer it', async () => {
  serve(
    application({
      status: 'pending_review',
      submitted_at: '2026-09-28T02:30:00Z',
      allowed_actions: [],
    }),
  );
  mount(<ApplicationHome />);
  await screen.findByText('Your store is under review.');
  expect(
    screen.queryByRole('button', { name: 'Withdraw application' }),
  ).toBeNull();
});

it('shows an example in every details field', async () => {
  serve(application());
  mount(<ApplicationDetailsScreen />);
  for (const hint of [
    'e.g. Lahug',
    'e.g. Cebu City',
    'e.g. Tindahan ni Rosa',
    'House number and street',
    'Landmarks, the gate colour, when to ring',
  ])
    expect(await screen.findByPlaceholderText(hint)).toBeOnTheScreen();
});

it('sets the pin on the full-screen map and shows it back on the details', async () => {
  serve(application());
  mount(<ApplicationDetailsScreen />);
  fireEvent.press(
    await screen.findByRole('button', {
      name: 'Move your store’s pin on the map',
    }),
  );
  expect(router.push).toHaveBeenCalledWith('/store-owner/application/pin');
  const request = usePinPickerStore.getState().request!;
  // The full map opens on the saved pin.
  expect(request).toMatchObject({ start: [121.1, 14.65], placed: true });
  act(() => request.onConfirm([123.9, 10.3], 'Sambag I'));
  expect(
    await screen.findByText('Pin set near Sambag I. Tap the map to move it.'),
  ).toBeOnTheScreen();
});

it('keeps Open my store shut until pickup hours are saved', async () => {
  serve(application({ status: 'approved', allowed_actions: [] }));
  mount(<SetupScreen />);
  expect(
    await screen.findByText('Save your pickup hours to open your store.'),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Open my store' })).toBeDisabled();
  fireEvent.press(screen.getByRole('button', { name: /^Pickup hours/ }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/store-owner/setup/[section]',
    params: { section: 'hours' },
  });
});

it('opens the store on the server once an open day is saved, then goes Home', async () => {
  settings = storeSettings({
    operating_hours: [
      { weekday: 1, is_closed: false, opens_at: '08:00', closes_at: '20:00' },
    ],
  });
  serve(application({ status: 'approved', allowed_actions: [] }));
  POST.mockResolvedValueOnce(
    ok({
      data: { ...settings, setup_completed_at: '2026-10-13T09:00:00+08:00' },
    }),
  );
  mount(<SetupScreen />);
  const open = await screen.findByRole('button', { name: 'Open my store' });
  await waitFor(() => expect(open).toBeEnabled());
  fireEvent.press(open);
  await waitFor(() =>
    expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/home'),
  );
  expect(POST).toHaveBeenCalledWith('/store-owner/store/open');
});

it('keeps the owner on setup when opening fails, without retrying', async () => {
  settings = storeSettings({
    operating_hours: [
      { weekday: 1, is_closed: false, opens_at: '08:00', closes_at: '20:00' },
    ],
  });
  serve(application({ status: 'approved', allowed_actions: [] }));
  POST.mockRejectedValueOnce(new Error('Network request failed'));
  mount(<SetupScreen />);
  const open = await screen.findByRole('button', { name: 'Open my store' });
  await waitFor(() => expect(open).toBeEnabled());
  fireEvent.press(open);
  // The re-read still shows the store unopened, so it did not land.
  expect(
    await screen.findByText(
      'Your store may not have opened. Check your connection, then try again.',
    ),
  ).toBeOnTheScreen();
  expect(POST).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).not.toHaveBeenCalled();
});

it('saves hours as the full settings, sending the other sections back unchanged', async () => {
  serve(application({ status: 'approved', allowed_actions: [] }));
  PATCH.mockImplementationOnce(async (_path, { body }) =>
    ok({ data: { ...settings, operating_hours: body.operating_hours } }),
  );
  mount(<SetupEditorScreen />);
  fireEvent.press(
    await screen.findByRole('switch', { name: 'Open on Monday' }),
  );
  await pickTime('Monday opens', 8, 0);
  expect(
    await screen.findByRole('button', { name: 'Monday opens, 8 AM' }),
  ).toBeOnTheScreen();
  await pickTime('Monday closes', 20, 0);
  expect(
    await screen.findByRole('button', { name: 'Monday closes, 8 PM' }),
  ).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Save hours' }));
  await waitFor(() => expect(PATCH).toHaveBeenCalledTimes(1));
  const body = PATCH.mock.calls[0][1].body;
  expect(body.operating_hours).toHaveLength(7);
  expect(body.operating_hours[0]).toEqual({
    weekday: 1,
    is_closed: false,
    opens_at: '08:00',
    closes_at: '20:00',
  });
  expect(body.operating_hours[6]).toEqual({
    weekday: 7,
    is_closed: true,
    opens_at: null,
    closes_at: null,
  });
  // Only the methods the store has: the e-wallets it never added are not invented here.
  expect(body.payment_methods.map((m: { method: string }) => m.method)).toEqual(
    ['cash'],
  );
  expect(body).toMatchObject({
    deferred_cod_enabled: true,
    max_deferred_cod_amount: 1500,
    deferred_cod_premium_rate: 2.5,
    small_parcel_fee: 15,
    max_parcel_capacity: 10,
  });
  await waitFor(() => expect(router.back).toHaveBeenCalled());
});

it('does not send hours whose opening is not before closing', async () => {
  serve(application({ status: 'approved', allowed_actions: [] }));
  mount(<SetupEditorScreen />);
  fireEvent.press(
    await screen.findByRole('switch', { name: 'Open on Monday' }),
  );
  fireEvent.press(screen.getByRole('button', { name: 'Save hours' }));
  // Said at the day and again on the pinned note, which can take the owner to it.
  expect(
    await screen.findAllByText("Set Monday's opening and closing times."),
  ).toHaveLength(2);
  expect(screen.getByText('Fix this before saving')).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Show me: Monday' }),
  ).toBeOnTheScreen();
  await pickTime('Monday opens', 20, 0);
  await pickTime('Monday closes', 8, 0);
  await screen.findByRole('button', { name: 'Monday closes, 8 AM' });
  fireEvent.press(screen.getByRole('button', { name: 'Save hours' }));
  expect(
    await screen.findAllByText('Opening time must be before closing time.'),
  ).toHaveLength(2);
  // No toast by the button: the note at the top of the page holds the problem.
  expect(useAlertStore.getState().message).toBe('');
  expect(PATCH).not.toHaveBeenCalled();
});

it("copies Monday's hours to every day and says so where it was pressed", async () => {
  serve(application({ status: 'approved', allowed_actions: [] }));
  mount(<SetupEditorScreen />);
  const copyButton = await screen.findByRole('button', {
    name: "Use Monday's hours every day",
  });
  expect(copyButton).toBeDisabled();
  expect(screen.getByText("Set Monday's hours first.")).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('switch', { name: 'Open on Monday' }));
  await pickTime('Monday opens', 7, 30);
  await pickTime('Monday closes', 19, 0);
  await screen.findByRole('button', { name: 'Monday closes, 7 PM' });
  fireEvent.press(copyButton);
  expect(
    screen.getByText(
      'Every day now opens 7:30 AM to 7 PM. Turn off the days you close.',
    ),
  ).toBeOnTheScreen();
  expect(screen.getByRole('switch', { name: 'Open on Sunday' })).toBeChecked();
  expect(
    screen.getByRole('button', { name: 'Sunday closes, 7 PM' }),
  ).toBeOnTheScreen();
  // The confirmation describes the hours only until they next change.
  fireEvent.press(screen.getByRole('switch', { name: 'Open on Sunday' }));
  expect(
    screen.queryByText(
      'Every day now opens 7:30 AM to 7 PM. Turn off the days you close.',
    ),
  ).toBeNull();
});

it('adds GCash or Maya, asks for its number, and saves the cards it has', async () => {
  mockSection = 'payments';
  serve(application({ status: 'approved', allowed_actions: [] }));
  PATCH.mockImplementationOnce(async (_path, { body }) =>
    ok({ data: { ...settings, payment_methods: body.payment_methods } }),
  );
  mount(<SetupEditorScreen />);
  expect(
    await screen.findByRole('switch', { name: 'Accept Cash' }),
  ).toBeChecked();
  // Only cash is set up, so GCash and Maya are offered, and no other wallet.
  expect(screen.queryByRole('switch', { name: 'Accept GCash' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Add Maya' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Add ShopeePay' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Add Maya' }));
  fireEvent.press(screen.getByRole('button', { name: 'Remove Maya' }));
  expect(screen.queryByRole('switch', { name: 'Accept Maya' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Add GCash' }));
  expect(screen.getByRole('switch', { name: 'Accept GCash' })).toBeChecked();
  expect(screen.queryByRole('button', { name: 'Add GCash' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Save payment methods' }));
  expect(
    await screen.findAllByText('Enter your GCash number, or turn GCash off.'),
  ).toHaveLength(2);
  expect(
    screen.getByRole('button', { name: 'Show me: GCash' }),
  ).toBeOnTheScreen();
  expect(PATCH).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('GCash number'), '0917 123 4567');
  fireEvent.press(screen.getByRole('button', { name: 'Save payment methods' }));
  await waitFor(() => expect(PATCH).toHaveBeenCalledTimes(1));
  expect(PATCH.mock.calls[0][1].body.payment_methods).toEqual([
    {
      method: 'cash',
      is_enabled: true,
      account_identifier: null,
      instructions: null,
    },
    {
      method: 'gcash',
      is_enabled: true,
      account_identifier: '0917 123 4567',
      instructions: null,
    },
  ]);
});

it('says a save may not have landed, and stays on the page', async () => {
  mockSection = 'capacity';
  serve(application({ status: 'approved', allowed_actions: [] }));
  PATCH.mockRejectedValueOnce(new Error('Network request failed'));
  mount(<SetupEditorScreen />);
  fireEvent.press(
    await screen.findByRole('button', { name: 'One more space' }),
  );
  expect(screen.getByLabelText('Total parcel spaces').props.value).toBe('11');
  fireEvent.press(screen.getByRole('button', { name: 'Save capacity' }));
  expect(
    await screen.findByText('Your settings may not have saved'),
  ).toBeOnTheScreen();
  expect(router.back).not.toHaveBeenCalled();
  expect(PATCH).toHaveBeenCalledTimes(1);
});

it('keeps the capacity steppers inside the allowed range', async () => {
  mockSection = 'capacity';
  settings = storeSettings({ max_parcel_capacity: 100 });
  serve(application({ status: 'approved', allowed_actions: [] }));
  mount(<SetupEditorScreen />);
  fireEvent.press(
    await screen.findByRole('button', { name: 'One more space' }),
  );
  expect(screen.getByLabelText('Total parcel spaces').props.value).toBe('100');
});

it('letters the store name on the sign as it is typed, and asks for every gap at once', async () => {
  // No application yet: GET answers 404.
  jest.mocked(getApiClient).mockReturnValue({
    GET: jest.fn(async () => ({
      error: { message: 'Not found.' },
      response: { ok: false, status: 404 },
    })),
    POST,
    PATCH,
  } as never);
  mount(<ApplicationDetailsScreen />);
  fireEvent.press(
    await screen.findByRole('button', { name: 'Save and continue' }),
  );
  for (const problem of [
    'Drop a pin on your store first.',
    'Enter your barangay.',
    'Enter your city.',
    'Enter your store name.',
    'Enter your street address.',
  ])
    expect(await screen.findByText(problem)).toBeOnTheScreen();
  // The problems sit at their fields, not in a notice by the button.
  expect(useAlertStore.getState().message).toBe('');
  expect(POST).not.toHaveBeenCalled();
  expect(screen.getByRole('header', { name: 'Your store' })).toBeOnTheScreen();
  fireEvent.changeText(
    screen.getByPlaceholderText('e.g. Tindahan ni Rosa'),
    'Tindahan ni Rosa',
  );
  expect(
    screen.getByRole('header', { name: 'Tindahan ni Rosa' }),
  ).toBeOnTheScreen();
});

it('draws no welcome credits when the server grants none', async () => {
  serve(application({ welcome_credits: 0, missing_document_types: [] }));
  mount(<ApplicationReviewScreen />);
  await screen.findByText('Your storefront');
  expect(screen.queryByText(/free parcel credit/)).toBeNull();
});

it('marks pickup hours as needed to open until an open day is saved', async () => {
  serve(application({ status: 'approved', allowed_actions: [] }));
  mount(<SetupScreen />);
  expect(
    await screen.findByRole('button', {
      name: 'Pickup hours, Not set, Needed to open',
    }),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText('Sarado, Not open yet')).toBeOnTheScreen();
});

it('sends Review back to the photos while the editable application is missing some', async () => {
  serve(application());
  mount(<ApplicationReviewScreen />);
  await waitFor(() =>
    expect(jest.mocked(Redirect).mock.calls.at(-1)?.[0]).toEqual({
      href: '/store-owner/application/documents',
    }),
  );
  expect(
    screen.queryByRole('button', { name: 'Submit for review' }),
  ).toBeNull();
});
