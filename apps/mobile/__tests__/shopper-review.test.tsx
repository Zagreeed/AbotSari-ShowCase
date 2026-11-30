import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { router } from 'expo-router';
import { ReviewScreen } from '@/features/review/review-screen';
import { BookingStatusScreen } from '@/features/booking/booking-status';
import { bookingApi, BookingApiError } from '@/features/booking/booking-api';
import { DecisionSheet } from '@/components/ui/decision-sheet';
import { useDecisionStore } from '@/stores/decision-store';
import { useAlertStore } from '@/stores/alert-store';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: require('react').useEffect,
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({
    user: { id: 1, shopper_profile: { id: 3, display_name: 'Maria S.' } },
  }),
}));
jest.mock('@/features/booking/recovery', () => ({
  readOperation: jest.fn().mockResolvedValue(null),
  mutateOnce: jest.fn(),
  canReplay: () => false,
  inFlight: () => false,
}));
jest.mock('@/features/booking/booking-api', () => ({
  ...jest.requireActual('@/features/booking/booking-api'),
  bookingApi: {
    detail: jest.fn(),
    rate: jest.fn(),
    editRating: jest.fn(),
    paymentPage: jest.fn(),
  },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn(() => ({})) }));
jest.mock('react-native-qrcode-svg', () => 'QRCode');

const day = 86400000;
const rating = (over: Record<string, unknown> = {}) => ({
  id: 5,
  booking_id: 42,
  score: 4,
  comment: 'Quick and friendly.',
  shopper: { first_name: 'Maria', last_initial: 'S.' },
  created_at: new Date(Date.now() - day).toISOString(),
  updated_at: new Date(Date.now() - day).toISOString(),
  editable_until: new Date(Date.now() + 6 * day).toISOString(),
  ...over,
});
const booking = (over: Record<string, unknown> = {}) =>
  ({
    id: 42,
    store_id: 7,
    status: 'completed',
    booking_type: 'walk_in',
    service_fee: '25.00',
    payment_status: 'confirmed',
    completed_at: '2026-10-13T06:10:00Z',
    created_at: '2026-10-13T05:00:00Z',
    store: {
      id: 7,
      name: 'Tindahan ni Aling Nena',
      address: '1 Gorordo Ave',
      barangay: 'Lahug',
      city: 'Cebu City',
    },
    parcels: [],
    parcel_summary: {
      total: 2,
      pending: 0,
      received: 0,
      claimed: 2,
      expired: 0,
    },
    allowed_actions: [],
    rating: null,
    ...over,
  }) as never;
const lost = () =>
  new BookingApiError(
    'The connection dropped. Check whether it went through before you try again.',
  );
const refused = (code: string, status = 409) =>
  new BookingApiError('Refused', status, { domain: [code] }, code);

function mount(element: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      {element}
      <DecisionSheet />
    </QueryClientProvider>,
  );
}
/** A POST that lands: from then on the server's booking carries the review, as the real one does. */
const lands = (saved: ReturnType<typeof rating>) => async () => {
  jest.mocked(bookingApi.detail).mockResolvedValue(booking({ rating: saved }));
  return saved as never;
};
/** The status screen only reads while live; this renderer has no AppState, so refresh it by hand. */
async function openBookingPage() {
  mount(<BookingStatusScreen id={42} />);
  const refresh = screen.queryByRole('button', { name: 'Refresh booking' });
  if (refresh) fireEvent.press(refresh);
  await waitFor(() => expect(bookingApi.detail).toHaveBeenCalled());
}
const review = (score = 0) =>
  mount(<ReviewScreen id={42} initialScore={score} />);
const submit = () => fireEvent.press(screen.getByTestId('review-submit'));

beforeEach(() => {
  jest.clearAllMocks();
  useDecisionStore.setState({ decision: null });
  useAlertStore.getState().dismiss();
  jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
  jest.mocked(bookingApi.detail).mockResolvedValue(booking());
});

describe('loading the booking', () => {
  it('shows the skeleton sign while the booking loads', () => {
    jest.mocked(bookingApi.detail).mockReturnValue(new Promise(() => {}));
    review();
    expect(screen.getByTestId('review-loading')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Post review' })).toBeDisabled();
  });

  it('offers Try again when the booking fails to load, and recovers', async () => {
    jest.mocked(bookingApi.detail).mockRejectedValueOnce(lost());
    review();
    expect(await screen.findByTestId('review-load-error')).toBeOnTheScreen();
    expect(screen.getByText("Couldn't load this booking.")).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('review-empty')).toBeOnTheScreen();
    expect(bookingApi.detail).toHaveBeenCalledTimes(2);
  });

  it('says plainly when the booking is not in the account, without the model text', async () => {
    jest
      .mocked(bookingApi.detail)
      .mockRejectedValue(
        new BookingApiError(
          'No query results for model [App\Models\Booking] 42.',
          404,
        ),
      );
    review();
    expect(
      await screen.findByText("This booking isn't in your account."),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/No query results/)).toBeNull();
  });

  it('says a booking that is not completed cannot be rated yet', async () => {
    jest
      .mocked(bookingApi.detail)
      .mockResolvedValue(booking({ status: 'active' }));
    review();
    expect(await screen.findByTestId('review-not-complete')).toBeOnTheScreen();
    expect(
      screen.getByText("This booking isn't complete yet."),
    ).toBeOnTheScreen();
  });
});

describe('the form', () => {
  it('asks for a star before Post is possible', async () => {
    review();
    expect(await screen.findByTestId('review-empty')).toBeOnTheScreen();
    expect(screen.getByText('How was your pickup?')).toBeOnTheScreen();
    expect(screen.getByText('2 parcels claimed')).toBeOnTheScreen();
    expect(screen.getByText('Choose a star rating to post.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Post review' })).toBeDisabled();
    expect(screen.getByText('Maria S.')).toBeOnTheScreen();
  });

  it('opens the field on the first star, with the verdict', async () => {
    review();
    fireEvent.press(await screen.findByTestId('star-4'));
    expect(screen.getByTestId('review-form')).toBeOnTheScreen();
    expect(screen.getByText('Good')).toBeOnTheScreen();
    expect(screen.getByText('4 of 5')).toBeOnTheScreen();
    expect(screen.getByText('Up to 1,000 characters')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Post review' })).toBeEnabled();
  });

  it('changes only the prompt copy for a low score', async () => {
    review(2);
    expect(await screen.findByText('Fair')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Sorry it fell short. Saying what went wrong helps the store fix it.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByPlaceholderText('What went wrong at the store?'),
    ).toBeOnTheScreen();
  });

  it('counts down near the 1,000 character limit, which the field enforces', async () => {
    review(4);
    const field = await screen.findByTestId('review-comment');
    expect(field.props.maxLength).toBe(1000);
    fireEvent.changeText(field, 'a'.repeat(950));
    expect(screen.getByText('50 characters left')).toBeOnTheScreen();
    fireEvent.changeText(field, 'a'.repeat(12));
    expect(screen.getByText('12 / 1,000')).toBeOnTheScreen();
  });

  it('disables Post while offline and keeps the draft', async () => {
    jest
      .mocked(NetInfo.addEventListener)
      .mockImplementation((listener: (s: never) => void) => {
        listener({ isConnected: false, isInternetReachable: false } as never);
        return jest.fn();
      });
    review(4);
    fireEvent.changeText(await screen.findByTestId('review-comment'), 'Kept');
    expect(
      screen.getByText("You're offline. Reconnect to post."),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Post review' })).toBeDisabled();
    expect(screen.getByDisplayValue('Kept')).toBeOnTheScreen();
  });

  it('asks before throwing away an unposted draft', async () => {
    review(4);
    fireEvent.changeText(await screen.findByTestId('review-comment'), 'Draft');
    fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText('Leave without posting?')).toBeOnTheScreen();
    expect(screen.getByText('Good · Not posted')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Keep writing' }));
    expect(router.back).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    fireEvent.press(
      await screen.findByRole('button', { name: 'Discard and leave' }),
    );
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('leaves at once when nothing was entered', async () => {
    review();
    await screen.findByTestId('review-empty');
    fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

describe('posting', () => {
  it('locks the form while the review is posting', async () => {
    jest.mocked(bookingApi.rate).mockReturnValue(new Promise(() => {}));
    review(4);
    await screen.findByTestId('review-form');
    submit();
    expect(
      await screen.findByRole('button', {
        name: 'Posting review, in progress',
      }),
    ).toBeDisabled();
    expect(screen.getByTestId('review-comment').props.editable).toBe(false);
  });

  it('pins the posted review to the sign, with a stars-only review allowed', async () => {
    jest
      .mocked(bookingApi.rate)
      .mockImplementation(lands(rating({ score: 5, comment: null })));
    review(5);
    await screen.findByTestId('review-form');
    submit();
    expect(await screen.findByTestId('review-posted')).toBeOnTheScreen();
    expect(bookingApi.rate).toHaveBeenCalledWith(42, { score: 5, comment: '' });
    expect(screen.getByText('Salamat, Maria!')).toBeOnTheScreen();
    expect(screen.getByText('No written review')).toBeOnTheScreen();
    expect(screen.getByText('From Maria S.')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Back to booking' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Edit review' }),
    ).toBeOnTheScreen();
  });

  it('says the booking was already reviewed when the server refuses a second one', async () => {
    jest
      .mocked(bookingApi.rate)
      .mockRejectedValue(refused('RATING_ALREADY_EXISTS'));
    review(4);
    await screen.findByTestId('review-form');
    submit();
    expect(await screen.findByTestId('review-exists')).toBeOnTheScreen();
    expect(
      screen.getByText('You already reviewed this booking.'),
    ).toBeOnTheScreen();
  });

  it('says the booking is not complete when the server says so', async () => {
    jest
      .mocked(bookingApi.rate)
      .mockRejectedValue(refused('RATING_BOOKING_INCOMPLETE'));
    review(4);
    await screen.findByTestId('review-form');
    submit();
    expect(await screen.findByTestId('review-not-complete')).toBeOnTheScreen();
  });

  it('shows a server validation error at the field', async () => {
    jest.mocked(bookingApi.rate).mockRejectedValue(
      new BookingApiError('Invalid', 422, {
        comment: ['The comment is too long.'],
      }),
    );
    review(4);
    await screen.findByTestId('review-form');
    submit();
    expect(
      await screen.findByText('The comment is too long.'),
    ).toBeOnTheScreen();
    expect(useAlertStore.getState()).toMatchObject({
      message: 'The comment is too long.',
      sticky: true,
      action: { label: 'Go to review' },
    });
  });

  it('keeps the draft after a lost answer and re-reads the booking before posting again', async () => {
    jest
      .mocked(bookingApi.rate)
      .mockRejectedValueOnce(lost())
      .mockImplementationOnce(lands(rating()));
    review(4);
    fireEvent.changeText(
      await screen.findByTestId('review-comment'),
      'Quick and friendly.',
    );
    submit();
    expect(
      await screen.findByText("We couldn't confirm your review was posted."),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Quick and friendly.')).toBeOnTheScreen();
    expect(bookingApi.rate).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('review-posted')).toBeOnTheScreen();
    // Read once on open and once before the retry; the retry posted only after that read came back empty.
    expect(
      jest.mocked(bookingApi.detail).mock.invocationCallOrder[1],
    ).toBeLessThan(jest.mocked(bookingApi.rate).mock.invocationCallOrder[1]!);
    expect(bookingApi.rate).toHaveBeenCalledTimes(2);
  });

  it('shows the review instead of posting again when the lost attempt had landed', async () => {
    jest.mocked(bookingApi.rate).mockRejectedValueOnce(lost());
    review(4);
    await screen.findByTestId('review-form');
    submit();
    await screen.findByText("We couldn't confirm your review was posted.");
    jest
      .mocked(bookingApi.detail)
      .mockResolvedValue(booking({ rating: rating() }));

    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('review-posted')).toBeOnTheScreen();
    expect(bookingApi.rate).toHaveBeenCalledTimes(1);
  });

  it('treats "already exists" after a lost answer as its own review landing', async () => {
    jest
      .mocked(bookingApi.rate)
      .mockRejectedValueOnce(lost())
      .mockRejectedValueOnce(refused('RATING_ALREADY_EXISTS'));
    review(4);
    await screen.findByTestId('review-form');
    submit();
    await screen.findByText("We couldn't confirm your review was posted.");
    // The re-read misses it (a replica lag, say), so the retry posts and gets the 409.
    jest
      .mocked(bookingApi.detail)
      .mockResolvedValueOnce(booking())
      .mockResolvedValue(booking({ rating: rating() }));
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('review-posted')).toBeOnTheScreen();
    expect(screen.queryByTestId('review-exists')).toBeNull();
  });
});

describe('a review that exists', () => {
  it('shows your review with its edit deadline and privacy line', async () => {
    jest
      .mocked(bookingApi.detail)
      .mockResolvedValue(booking({ rating: rating() }));
    review();
    expect(await screen.findByTestId('review-yours')).toBeOnTheScreen();
    expect(screen.getByText('“Quick and friendly.”')).toBeOnTheScreen();
    expect(screen.getByText(/You can edit it until/)).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Shoppers see it without your name. The store sees Maria S..',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Edit review' }),
    ).toBeOnTheScreen();
  });

  it('labels a review read while offline as last loaded', async () => {
    jest
      .mocked(NetInfo.addEventListener)
      .mockImplementation((listener: (s: never) => void) => {
        listener({ isConnected: false, isInternetReachable: false } as never);
        return jest.fn();
      });
    jest
      .mocked(bookingApi.detail)
      .mockResolvedValue(booking({ rating: rating() }));
    review();
    expect(
      await screen.findByText(
        "You're offline. This is your review as last loaded.",
      ),
    ).toBeOnTheScreen();
  });

  it('is final once the server deadline has passed, with no way to edit', async () => {
    jest.mocked(bookingApi.detail).mockResolvedValue(
      booking({
        rating: rating({
          created_at: new Date(Date.now() - 8 * day).toISOString(),
          editable_until: new Date(Date.now() - day).toISOString(),
        }),
      }),
    );
    review();
    expect(await screen.findByTestId('review-final')).toBeOnTheScreen();
    expect(screen.getByText('This review is final')).toBeOnTheScreen();
    expect(screen.getByText('Final')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Edit review' })).toBeNull();
  });

  async function startEditing() {
    jest
      .mocked(bookingApi.detail)
      .mockResolvedValue(booking({ rating: rating() }));
    review();
    fireEvent.press(await screen.findByRole('button', { name: 'Edit review' }));
    expect(screen.getByTestId('review-editing')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Quick and friendly.')).toBeOnTheScreen();
    expect(
      screen.getByText(/Editable until .* After that, this review is final\./),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('star-5'));
    fireEvent.changeText(screen.getByTestId('review-comment'), 'Even better.');
  }

  it('saves an edit and confirms it in place', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    try {
      await startEditing();
      jest.mocked(bookingApi.editRating).mockImplementation(
        lands(
          rating({
            score: 5,
            comment: 'Even better.',
            updated_at: new Date().toISOString(),
          }),
        ),
      );
      fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByTestId('review-saved')).toBeOnTheScreen();
      expect(bookingApi.editRating).toHaveBeenCalledWith(42, {
        score: 5,
        comment: 'Even better.',
      });
      expect(screen.getByText('Review updated')).toBeOnTheScreen();
      expect(screen.getByText(/^Edited /)).toBeOnTheScreen();
      act(() => jest.advanceTimersByTime(2400));
      expect(screen.getByTestId('review-yours')).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });

  it('cancels an edit without touching the stored review', async () => {
    await startEditing();
    fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByTestId('review-yours')).toBeOnTheScreen();
    expect(screen.getByText('“Quick and friendly.”')).toBeOnTheScreen();
    expect(bookingApi.editRating).not.toHaveBeenCalled();
  });

  it('turns final when the server says the window closed', async () => {
    await startEditing();
    jest
      .mocked(bookingApi.editRating)
      .mockRejectedValue(refused('RATING_EDIT_WINDOW_EXPIRED'));
    fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByTestId('review-final')).toBeOnTheScreen();
  });

  it('re-reads the review after a lost save and never resends on its own', async () => {
    await startEditing();
    jest.mocked(bookingApi.editRating).mockRejectedValue(lost());
    fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(
        "We couldn't confirm your changes were saved. Your edits are kept; check your connection, then save again.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Even better.')).toBeOnTheScreen();
    expect(bookingApi.detail).toHaveBeenCalledTimes(2);
    expect(bookingApi.editRating).toHaveBeenCalledTimes(1);
  });

  it('counts a lost save as saved when the stored review already matches', async () => {
    await startEditing();
    jest.mocked(bookingApi.editRating).mockRejectedValue(lost());
    jest
      .mocked(bookingApi.detail)
      .mockResolvedValue(
        booking({ rating: rating({ score: 5, comment: 'Even better.' }) }),
      );
    fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByTestId('review-saved')).toBeOnTheScreen();
  });

  it('falls back to posting when the review to edit is gone', async () => {
    await startEditing();
    jest
      .mocked(bookingApi.editRating)
      .mockRejectedValue(refused('RATING_NOT_FOUND', 404));
    jest.mocked(bookingApi.detail).mockResolvedValue(booking());
    fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByRole('button', { name: 'Post review' }),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Even better.')).toBeOnTheScreen();
  });
});

describe('the prompt on the booking page', () => {
  beforeEach(() => {
    jest.mocked(bookingApi.paymentPage).mockResolvedValue({
      data: [],
      meta: { current_page: 1, last_page: 1 },
    } as never);
  });

  it('opens the form holding the tapped score', async () => {
    await openBookingPage();
    expect(await screen.findByTestId('rate-prompt')).toBeOnTheScreen();
    expect(
      screen.getByText('Tap a star to start your review.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('star-3'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/shopper/review/[booking]',
      params: { booking: 42, score: 3 },
    });
  });

  it('shows a rated booking its review instead of the stars', async () => {
    jest
      .mocked(bookingApi.detail)
      .mockResolvedValue(booking({ rating: rating() }));
    await openBookingPage();
    fireEvent.press(
      await screen.findByRole('button', { name: 'See your review' }),
    );
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/shopper/review/[booking]',
      params: { booking: 42 },
    });
  });

  it('is absent before the booking completes', async () => {
    jest
      .mocked(bookingApi.detail)
      .mockResolvedValue(booking({ status: 'active' }));
    await openBookingPage();
    await screen.findByText('Booking 42');
    expect(screen.queryByTestId('rate-prompt')).toBeNull();
  });
});
