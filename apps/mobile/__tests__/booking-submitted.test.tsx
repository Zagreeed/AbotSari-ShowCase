import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { BookingSubmittedScreen } from '@/features/booking/booking-submitted';
import { bookingApi, type Booking } from '@/features/booking/booking-api';
import type { BookingType } from '@/features/booking/draft';
import { DecisionSheet } from '@/components/ui/decision-sheet';
import { useDecisionStore } from '@/stores/decision-store';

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
  useSession: () => ({ user: { id: 1 } }),
}));
jest.mock('@/features/booking/booking-api', () => ({
  ...jest.requireActual('@/features/booking/booking-api'),
  bookingApi: { qr: jest.fn() },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn(() => ({})) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => true) }));

const qr = bookingApi.qr as jest.Mock;

// Both heroes are decorative and hidden from assistive technology, so querying them has to opt in.
const hidden = { includeHiddenElements: true } as const;

const booking = (type: BookingType = 'walk_in', id = 12) =>
  ({
    id,
    store_id: 3,
    booking_type: type,
    status: 'pending',
    service_fee: '25.00',
    currency: 'PHP',
    store: {
      id: 3,
      name: "Aling Nena's Sari-Sari Store",
      address: '123 Mabini St.',
      barangay: 'Brgy. San Roque',
      city: 'Pasig',
    },
    allowed_actions: ['cancel'],
  }) as unknown as Booking;

function mount(
  type: BookingType = 'walk_in',
  id = 12,
  patch?: Partial<Booking>,
) {
  const onOpenQr = jest.fn();
  const onViewStatus = jest.fn();
  const onCancel = jest.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      <BookingSubmittedScreen
        id={id}
        booking={{ ...booking(type, id), ...patch }}
        onOpenQr={onOpenQr}
        onViewStatus={onViewStatus}
        onCancel={onCancel}
      />
      <DecisionSheet />
    </QueryClientProvider>,
  );
  return { onOpenQr, onViewStatus, onCancel };
}

beforeEach(() => {
  jest.clearAllMocks();
  // useLiveScreen gates the booking-QR query on a focused, foregrounded, online screen. The
  // confirmation always opens in that state; jest-expo does not default AppState to active.
  (AppState as unknown as { currentState: string }).currentState = 'active';
  qr.mockRejectedValue(new Error('not found'));
  useDecisionStore.setState({ decision: null });
});

describe('request sent', () => {
  it('shows the real server booking id, never a fabricated reference', () => {
    mount('walk_in', 12);
    expect(screen.getByText('Booking #12 · Walk-In')).toBeTruthy();
    expect(screen.queryByText(/#\d{5,}/)).toBeNull();
  });

  it('names the store on its sign and its deduplicated address on the card', () => {
    mount();
    expect(
      screen.getByRole('header', { name: "Aling Nena's Sari-Sari Store" }),
    ).toBeTruthy();
    expect(
      screen.getByText(/123 Mabini St\., Brgy\. San Roque, Pasig/),
    ).toBeTruthy();
  });

  it('says where the booking stands in words, never the raw enum', () => {
    mount();
    expect(screen.getByLabelText('Booking progress: Accepted')).toBeTruthy();
    expect(screen.getByText('Accepted · your turn')).toBeTruthy();
    expect(screen.queryByText('pending')).toBeNull();
    expect(screen.queryByText(/walk_in/)).toBeNull();
  });

  it('routes walk-in bookings to the full-size QR', () => {
    const { onOpenQr } = mount('walk_in');
    fireEvent.press(screen.getByRole('button', { name: 'Open full-size QR' }));
    expect(onOpenQr).toHaveBeenCalled();
  });

  it('routes other booking types to the booking', () => {
    const { onViewStatus } = mount('on_demand');
    expect(
      screen.queryByRole('button', { name: 'Open full-size QR' }),
    ).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'View booking' }));
    expect(onViewStatus).toHaveBeenCalled();
  });

  it('treats an On-Demand request as a wait, not a decision the store has made', () => {
    mount('on_demand', 12, {
      response_deadline_at: new Date(Date.now() + 9 * 60_000).toISOString(),
    } as Partial<Booking>);
    // The store has not answered, so no success check and no celebration.
    expect(screen.queryByTestId('booking-static-done', hidden)).toBeNull();
    expect(screen.getByText('Accepted · store’s turn')).toBeTruthy();
    // The countdown formats the server's own deadline and never invents one.
    expect(screen.getByText(/^\d+m \d+s left$/)).toBeTruthy();
    // The absolute deadline sits underneath it, so the countdown is never the only record of it.
    expect(screen.getByText(/^Response window ends .+PHT$/)).toBeTruthy();
    expect(screen.getByText(/^Answers by /)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel request' })).toBeTruthy();
  });

  it('says a closed response window plainly: not declined, and not still open to the store', () => {
    mount('on_demand', 12, {
      response_deadline_at: new Date(Date.now() - 1_000).toISOString(),
    } as Partial<Booking>);
    expect(screen.queryByText(/ left$/)).toBeNull();
    expect(screen.getAllByText(/^Window ended /).length).toBeGreaterThan(0);
    // The store can no longer accept (the server refuses it), so the page never says it can.
    expect(
      screen.getByText(
        'The store didn’t answer in time. Nothing was charged; this request closes shortly.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/can still reply/)).toBeNull();
    // A closed window is not a declined booking; only the server moves the status.
    expect(screen.queryByText('Declined')).toBeNull();
  });

  it('omits the countdown when the server issued no response deadline', () => {
    mount('on_demand');
    expect(screen.queryByText(/ left$/)).toBeNull();
    expect(screen.queryByText(/^Window ended/)).toBeNull();
  });

  it.each<BookingType>(['walk_in', 'pre_scheduled', 'on_demand'])(
    'hangs the stages on the line for a %s request, the store accepting next',
    (type) => {
      mount(type);
      expect(screen.getByLabelText('Booking progress: Accepted')).toBeTruthy();
      expect(screen.getByText('Booked')).toBeTruthy();
    },
  );

  it('never asks for a booking QR for a type that has none', () => {
    mount('pre_scheduled');
    expect(qr).not.toHaveBeenCalled();
  });

  it('renders only the validity the server issued', async () => {
    qr.mockResolvedValue({
      booking_qr: 'abotsari_booking:v1:token',
      expires_at: new Date(Date.now() + 2 * 3_600_000).toISOString(),
    });
    mount('walk_in');
    await waitFor(() =>
      expect(screen.getByText(/^Valid for \dh \d+m$/)).toBeTruthy(),
    );
    expect(
      screen.getByLabelText(
        'Booking request QR code for the store owner to scan',
      ),
    ).toBeTruthy();
    // The screen states no duration of its own when the server has not given one.
    expect(screen.queryByText(/24 hours/)).toBeNull();
  });

  it('omits the validity when the QR request fails', async () => {
    mount('walk_in');
    await waitFor(() => expect(qr).toHaveBeenCalled());
    expect(screen.queryByText(/^Valid for/)).toBeNull();
    expect(screen.queryByText(/\d+ hours/)).toBeNull();
  });

  it('copies the store address through the guarded native loader', async () => {
    mount();
    fireEvent.press(screen.getByRole('button', { name: 'Copy store address' }));
    await waitFor(() =>
      expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
        '123 Mabini St., Brgy. San Roque, Pasig',
      ),
    );
    expect(screen.getByText('Copied.')).toBeTruthy();
  });

  it('reports a copy failure inline instead of crashing', async () => {
    (Clipboard.setStringAsync as jest.Mock).mockResolvedValue(false);
    mount();
    fireEvent.press(screen.getByRole('button', { name: 'Copy store address' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
  });

  it('offers a way back to store discovery, and says the request stays open', () => {
    mount();
    expect(screen.getByText('This request stays open.')).toBeTruthy();
    fireEvent.press(
      screen.getByRole('button', { name: 'Choose another store' }),
    );
    expect(router.replace).toHaveBeenCalledWith('/shopper/home');
  });

  it('waits rather than celebrates on a pre-scheduled request', () => {
    // jest.setup.ts pins useReducedMotion to true, so these are the static marks.
    mount('pre_scheduled');
    expect(screen.getByTestId('booking-static-waiting', hidden)).toBeTruthy();
    expect(screen.queryByTestId('booking-static-done', hidden)).toBeNull();
    expect(
      screen.getByLabelText('Pinned at the store, not accepted yet: 1 parcel'),
    ).toBeTruthy();
    // No duration: the clock starts at acceptance and the server owns its length.
    expect(screen.queryByText(/\d+ minutes/)).toBeNull();
  });

  it('ends a pre-scheduled page with its own actions, not a pinned footer', () => {
    mount('pre_scheduled');
    // A pre-scheduled shopper is not the one travelling to the store; the courier is.
    expect(
      screen.queryByRole('button', { name: 'Copy store address' }),
    ).toBeNull();
    expect(screen.getByRole('button', { name: 'View booking' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel request' })).toBeTruthy();
  });

  it('gives a walk-in the QR, the address and a way out', () => {
    mount('walk_in');
    for (const name of [
      'Open full-size QR',
      'Copy store address',
      'Choose another store',
      'Cancel request',
    ])
      expect(screen.getByRole('button', { name })).toBeTruthy();
    // The board's walk-in page ends with its way out only; the QR is what moves it on.
    expect(screen.queryByRole('button', { name: 'View booking' })).toBeNull();
  });

  it('opens the booking for a pending request', () => {
    const { onViewStatus } = mount('pre_scheduled');
    fireEvent.press(screen.getByRole('button', { name: 'View booking' }));
    expect(onViewStatus).toHaveBeenCalled();
  });

  it('never offers a cancel the server did not authorise', () => {
    mount('pre_scheduled', 12, { allowed_actions: [] } as Partial<Booking>);
    expect(screen.queryByRole('button', { name: 'Cancel request' })).toBeNull();
    // The rest of the screen is unaffected: only the action the server withheld is gone.
    expect(screen.getByRole('button', { name: 'View booking' })).toBeTruthy();
  });

  it('confirms before cancelling and does nothing if the confirm is dismissed', () => {
    const { onCancel } = mount('pre_scheduled');
    fireEvent.press(screen.getByRole('button', { name: 'Cancel request' }));
    // Pressing the button alone must not end the request, and the sheet names the request.
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByText('Cancel this request?')).toBeTruthy();
    expect(screen.getByText('Booking #12 · 1 parcel')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Keep request' }));
    expect(onCancel).not.toHaveBeenCalled();
    expect(useDecisionStore.getState().decision).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Cancel request' }));
    // The sheet's confirm shares the page button's name; it is the last one drawn.
    fireEvent.press(
      screen.getAllByRole('button', { name: 'Cancel request' }).at(-1)!,
    );
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('heads each type with what is true of it', () => {
    // Nothing leaves the phone for a walk-in: the QR is what reaches the store, in person.
    mount('walk_in');
    expect(
      screen.getByRole('header', { name: 'Your booking QR is ready' }),
    ).toBeTruthy();
    expect(screen.queryByText(/^Sent to/)).toBeNull();

    screen.unmount();
    mount('on_demand');
    expect(
      screen.getByRole('header', {
        name: "Sent to Aling Nena's Sari-Sari Store",
      }),
    ).toBeTruthy();
  });

  it('renders no Lottie under reduced motion', () => {
    // jest.setup.ts pins useReducedMotion to true, so this is the default path.
    mount('pre_scheduled');
    expect(screen.queryByTestId('lottie')).toBeNull();
  });

  it('gives an unknown booking type neutral words, never the walk-in QR path', () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const unknown = { ...booking(), booking_type: 'drone_drop' } as Booking;
    render(
      <QueryClientProvider client={client}>
        <BookingSubmittedScreen
          id={12}
          booking={unknown}
          onOpenQr={jest.fn()}
          onViewStatus={jest.fn()}
        />
      </QueryClientProvider>,
    );
    expect(
      screen.queryByRole('button', { name: 'Open full-size QR' }),
    ).toBeNull();
    expect(screen.queryByText(/drone_drop/)).toBeNull();
    expect(screen.getByText('Booking #12')).toBeTruthy();
    expect(qr).not.toHaveBeenCalled();
  });

  it('never leaks an unknown status', () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const unknown = { ...booking(), status: 'quarantined' } as Booking;
    render(
      <QueryClientProvider client={client}>
        <BookingSubmittedScreen
          id={12}
          booking={unknown}
          onOpenQr={jest.fn()}
          onViewStatus={jest.fn()}
        />
      </QueryClientProvider>,
    );
    expect(screen.queryByText(/quarantined/)).toBeNull();
  });

  it('clears the copy confirmation on its own but leaves a failure standing', async () => {
    jest.useFakeTimers();
    try {
      // clearAllMocks leaves implementations in place, so an earlier failure case would
      // otherwise still be resolving false here.
      (Clipboard.setStringAsync as jest.Mock).mockResolvedValue(true);
      mount();
      // waitFor cannot drive itself on fake timers; flush the clipboard promise directly.
      const settle = async () => {
        await act(async () => {});
        await act(async () => {});
      };
      fireEvent.press(
        screen.getByRole('button', { name: 'Copy store address' }),
      );
      await settle();
      expect(screen.getByText('Copied.')).toBeTruthy();
      act(() => jest.advanceTimersByTime(2000));
      expect(screen.queryByText('Copied.')).toBeNull();

      // A copy failure is not transient: it waits for the next attempt.
      (Clipboard.setStringAsync as jest.Mock).mockResolvedValue(false);
      fireEvent.press(
        screen.getByRole('button', { name: 'Copy store address' }),
      );
      await settle();
      expect(screen.getByRole('alert')).toBeTruthy();
      act(() => jest.advanceTimersByTime(10000));
      expect(screen.getByRole('alert')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('renders its own loading state rather than handing off to a plainer page', () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const onRefresh = jest.fn();
    render(
      <QueryClientProvider client={client}>
        <BookingSubmittedScreen
          id={12}
          booking={undefined}
          refreshing={false}
          onRefresh={onRefresh}
          onOpenQr={jest.fn()}
          onViewStatus={jest.fn()}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('header', { name: 'Request sent' })).toBeTruthy();
    expect(
      screen.getByText('The store has your request. Getting its details…'),
    ).toBeTruthy();
    expect(screen.getByText('Getting the details')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalled();
    expect(screen.getByText('This request stays open.')).toBeTruthy();
    // Nothing may claim a booking type or QR before the server has described one.
    expect(
      screen.queryByRole('button', { name: 'Open full-size QR' }),
    ).toBeNull();
    expect(qr).not.toHaveBeenCalled();
    expect(screen.queryByText(/Walk-In/)).toBeNull();
  });

  it('keeps every string inside a Text node', () => {
    mount();
    const stray: string[] = [];
    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(walk);
      const element = node as { type?: string; children?: unknown };
      const children = Array.isArray(element.children) ? element.children : [];
      for (const child of children) {
        if (typeof child === 'string' && element.type !== 'Text')
          stray.push(child);
      }
      children.forEach(walk);
    };
    walk(screen.toJSON());
    expect(stray).toEqual([]);
  });
});
