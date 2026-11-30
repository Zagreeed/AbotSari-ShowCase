import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { router } from 'expo-router';
import { ProfileScreen } from '@/features/auth/screens/profile-screen';
import { ProfileEditScreen } from '@/features/auth/screens/profile-edit-screen';
import { AccountScreen } from '@/features/auth/screens/account-screen';
import { authApi, AuthApiError, type Account } from '@/features/auth/auth-api';
import { getApiClient } from '@/lib/api-client';
import { useShopperShell } from '@/stores/shopper-shell-store';

const mockLogout = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: require('react').useEffect,
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ user: mockAccount, logout: mockLogout }),
}));
jest.mock('@/features/auth/auth-api', () => ({
  ...jest.requireActual('@/features/auth/auth-api'),
  authApi: {
    account: jest.fn(),
    updateProfile: jest.fn(),
    logoutAll: jest.fn(),
    deactivate: jest.fn(),
  },
}));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));

const mockAccount: Account = {
  id: 1,
  name: 'Maria Santos',
  first_name: 'Maria',
  last_name: 'Santos',
  email: 'maria@example.com',
  email_verified: true,
  email_verified_at: '2026-09-05T00:00:00Z',
  mobile_number: '+639171234567',
  role: 'shopper',
  is_active: true,
  shopper_profile: { id: 3, default_address: null, display_name: 'Maria S.' },
};

/** The newest page as the server sends it: newest first. */
const ROSA = 'Tindahan ni Rosa';
const PAGE = [
  ROSA,
  'Aling Nena Store',
  ROSA,
  'JM Sari-Sari',
  ROSA,
  'Kuya Ben’s Store',
  ROSA,
  'Aling Nena Store',
  ROSA,
  'JM Sari-Sari',
  ROSA,
  ROSA,
];
const GET = jest.fn();
const pickups = (total: number, names = PAGE.slice(0, Math.min(total, 12))) =>
  GET.mockResolvedValue({
    data: {
      data: names.map((name) => ({ store: { id: 1, name } })),
      meta: { total },
    },
    response: { status: 200 },
  });
const offline = () =>
  jest
    .mocked(NetInfo.addEventListener)
    .mockImplementation((listener: (state: never) => void) => {
      listener({ isConnected: false, isInternetReachable: false } as never);
      return jest.fn();
    });
/** A request held in flight until the test settles it, so nothing is left pending at the end. */
function held<T>() {
  let settle!: (value: T) => void;
  const promise = new Promise<T>((resolve) => (settle = resolve));
  return { promise, settle };
}
const failure = (status: number, extra: Partial<AuthApiError> = {}) =>
  Object.assign(new AuthApiError('Refused', status), extra);

function mount(element: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  client.setQueryData(['auth', 'account'], mockAccount);
  render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  return client;
}

beforeEach(() => {
  jest.clearAllMocks();
  useShopperShell.setState({ profileSaved: false });
  jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
  jest.mocked(getApiClient).mockReturnValue({ GET } as never);
  jest.mocked(authApi.account).mockResolvedValue(mockAccount);
  pickups(7);
});

describe('profile', () => {
  it('draws the account, the counter name and the receipt from the server', async () => {
    mount(<ProfileScreen />);
    expect(
      screen.getByRole('header', { name: 'Maria Santos' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText('At the counter, stores see you as Maria S.'),
    ).toBeOnTheScreen();
    // "Your details" was removed from Profile; the account's contact details live on Edit.
    expect(screen.queryByText('Your details')).toBeNull();
    expect(
      await screen.findByLabelText('Completed pickups: 7'),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Tindahan ni Rosa, 4 pickups'),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Aling Nena Store, 1 pickup'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Your last/)).toBeNull();
    expect(GET).toHaveBeenCalledWith('/transactions', {
      params: { query: { status: 'completed', per_page: 12 } },
      signal: expect.anything(),
    });
  });

  it('lists the busiest four stores, then how many more', async () => {
    pickups(5, ['A', 'B', 'C', 'D', 'E']);
    mount(<ProfileScreen />);
    expect(await screen.findByText('and 1 more store')).toBeOnTheScreen();
  });

  it('profile-first: a real zero offers Find a store', async () => {
    pickups(0);
    mount(<ProfileScreen />);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Find a store' }),
    );
    expect(screen.getByText('No pickups yet')).toBeOnTheScreen();
    expect(router.dismissTo).toHaveBeenCalledWith('/shopper/home');
  });

  it('profile-regular: counts only the fetched page and says so', async () => {
    pickups(148);
    mount(<ProfileScreen />);
    expect(await screen.findByText('Your last 12')).toBeOnTheScreen();
    expect(screen.getByLabelText('Completed pickups: 148')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Tindahan ni Rosa, 7 pickups'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('link', { name: 'See bookings' }));
    expect(router.replace).toHaveBeenCalledWith('/shopper/bookings');
  });

  it('profile-counting: the receipt waits without drawing a number', () => {
    GET.mockReturnValue(new Promise(() => {}));
    mount(<ProfileScreen />);
    expect(screen.getByText('Counting your pickups…')).toBeOnTheScreen();
    expect(screen.queryByText('Completed')).toBeNull();
    // The account is real while the receipt prints.
    expect(
      screen.getByRole('header', { name: 'Maria Santos' }),
    ).toBeOnTheScreen();
  });

  it('profile-count-failed: never a 0, and Retry reads again', async () => {
    GET.mockResolvedValueOnce({ response: { status: 500 } });
    mount(<ProfileScreen />);
    expect(
      await screen.findByText('Couldn’t load your pickups'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('0')).toBeNull();
    fireEvent.press(
      screen.getByRole('button', { name: 'Retry loading your pickups' }),
    );
    expect(
      await screen.findByLabelText('Completed pickups: 7'),
    ).toBeOnTheScreen();
    expect(GET).toHaveBeenCalledTimes(2);
  });

  it('profile-offline: cached read with its time; Edit off, Log out on', async () => {
    offline();
    mount(<ProfileScreen />);
    expect(await screen.findByText(/^As of /)).toBeOnTheScreen();
    expect(screen.getByText('You’re offline')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Edit your profile. Needs a connection',
      }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeEnabled();
  });

  it('profile-offline with nothing loaded says so rather than counting', () => {
    offline();
    GET.mockReturnValue(new Promise(() => {}));
    mount(<ProfileScreen />);
    expect(
      screen.getByText('Your pickups load when you reconnect.'),
    ).toBeOnTheScreen();
  });

  it('profile-saved: the success line names the new counter name', () => {
    useShopperShell.setState({ profileSaved: true });
    mount(<ProfileScreen />);
    expect(
      screen.getByText('Details saved. Stores see you as Maria S.'),
    ).toBeOnTheScreen();
  });

  it('Edit profile opens Edit details, and the row opens Account & security', () => {
    mount(<ProfileScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Edit your profile' }));
    expect(router.push).toHaveBeenNthCalledWith(1, '/shopper/profile/edit');
    fireEvent.press(screen.getByTestId('account-row'));
    expect(router.push).toHaveBeenLastCalledWith('/shopper/profile/account');
  });

  it('a 401 on the account read ends the session', async () => {
    jest.mocked(authApi.account).mockRejectedValue(failure(401));
    const client = mount(<ProfileScreen />);
    await act(() =>
      client.invalidateQueries({ queryKey: ['auth', 'account'] }),
    );
    await waitFor(() => expect(mockLogout).toHaveBeenCalled());
  });
});

describe('logout', () => {
  it('asks first; Stay signed in keeps the session', () => {
    mount(<ProfileScreen />);
    fireEvent.press(screen.getByTestId('logout'));
    const sheet = screen.getByTestId('logout-sheet');
    expect(within(sheet).getByText('Log out of AbotSari?')).toBeOnTheScreen();
    expect(mockLogout).not.toHaveBeenCalled();
    fireEvent.press(
      within(sheet).getByRole('button', { name: 'Stay signed in' }),
    );
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('logs this phone out once confirmed', () => {
    mount(<ProfileScreen />);
    fireEvent.press(screen.getByTestId('logout'));
    fireEvent.press(screen.getByTestId('logout-confirm'));
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(mockLogout).toHaveBeenCalledWith();
  });
});

describe('edit', () => {
  const type = (id: string, text: string) =>
    fireEvent.changeText(screen.getByTestId(id), text);

  it('prefills from the account and previews the counter name', () => {
    mount(<ProfileEditScreen />);
    expect(screen.getByTestId('first-name').props.value).toBe('Maria');
    expect(screen.getByTestId('last-name').props.value).toBe('Santos');
    expect(screen.getByTestId('mobile-number').props.value).toBe('9171234567');
    expect(screen.getByText('Maria S.')).toBeOnTheScreen();
    type('first-name', 'Ana');
    type('last-name', 'Reyes');
    expect(screen.getByText('Ana R.')).toBeOnTheScreen();
  });

  it('saves, updates the account everywhere and goes back to the saved line', async () => {
    const saved = {
      ...mockAccount,
      first_name: 'Ana',
      name: 'Ana Santos',
      shopper_profile: { id: 3, default_address: null, display_name: 'Ana S.' },
    };
    jest.mocked(authApi.updateProfile).mockResolvedValue(saved);
    // The re-read after the save returns what the server now holds.
    jest.mocked(authApi.account).mockResolvedValue(saved);
    const client = mount(<ProfileEditScreen />);
    type('first-name', ' Ana ');
    type('mobile-number', '0917 123 4567');
    fireEvent.press(screen.getByTestId('save-details'));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(authApi.updateProfile).toHaveBeenCalledWith({
      firstName: 'Ana',
      lastName: 'Santos',
      mobileNumber: '+639171234567',
    });
    expect(client.getQueryData(['auth', 'account'])).toMatchObject({
      first_name: 'Ana',
    });
    expect(useShopperShell.getState().profileSaved).toBe(true);
  });

  it('edit-saving: fields lock while the save is in flight', async () => {
    const request = held<Account>();
    jest.mocked(authApi.updateProfile).mockReturnValue(request.promise);
    mount(<ProfileEditScreen />);
    fireEvent.press(screen.getByTestId('save-details'));
    await waitFor(() =>
      expect(screen.getByTestId('first-name').props.editable).toBe(false),
    );
    expect(
      screen.getByRole('button', { name: 'Saving…, in progress' }),
    ).toBeDisabled();
    await act(async () => request.settle(mockAccount));
  });

  it('edit-errors: the server’s messages, verbatim, under their fields', async () => {
    jest.mocked(authApi.updateProfile).mockRejectedValue(
      failure(422, {
        fields: {
          lastName: 'The last name field is required.',
          mobileNumber: 'The mobile number has already been taken.',
        },
      }),
    );
    mount(<ProfileEditScreen />);
    type('last-name', '');
    fireEvent.press(screen.getByTestId('save-details'));
    expect(await screen.findByText('2 details need a fix')).toBeOnTheScreen();
    expect(
      screen.getByText('The last name field is required.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('The mobile number has already been taken.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('first-name').props.value).toBe('Maria');
    expect(router.back).not.toHaveBeenCalled();
  });

  it('edit-failed: keeps what was typed and lets the person save again', async () => {
    jest.mocked(authApi.updateProfile).mockRejectedValueOnce(failure(0));
    mount(<ProfileEditScreen />);
    type('first-name', 'Ana');
    fireEvent.press(screen.getByTestId('save-details'));
    expect(
      await screen.findByText('Couldn’t save your details'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('first-name').props.value).toBe('Ana');
    // Nothing was sent again on its own.
    expect(authApi.updateProfile).toHaveBeenCalledTimes(1);
    jest.mocked(authApi.updateProfile).mockResolvedValue(mockAccount);
    fireEvent.press(screen.getByTestId('save-details'));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
  });
});

describe('account & security', () => {
  const open = (testID: 'logout-all' | 'close-account') => {
    mount(<AccountScreen />);
    fireEvent.press(screen.getByTestId(testID));
    fireEvent.press(screen.getByTestId('leave-confirm'));
  };

  it('shows who is signed in; offline, both actions say they need a connection', () => {
    offline();
    mount(<AccountScreen />);
    expect(screen.getByText('maria@example.com')).toBeOnTheScreen();
    expect(screen.getByTestId('logout-all')).toBeDisabled();
    expect(screen.getByTestId('close-account')).toBeDisabled();
    expect(screen.getAllByText('Needs a connection.')).toHaveLength(2);
  });

  it('logout-everywhere: confirmed, it ends every session and signs this phone out', async () => {
    jest.mocked(authApi.logoutAll).mockResolvedValue({} as never);
    mount(<AccountScreen />);
    fireEvent.press(screen.getByTestId('logout-all'));
    expect(screen.getByText('Log out on every phone?')).toBeOnTheScreen();
    expect(authApi.logoutAll).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('leave-confirm'));
    await waitFor(() =>
      expect(mockLogout).toHaveBeenCalledWith({
        revoked: true,
        welcome: false,
        notice: 'You’re signed out on every phone.',
      }),
    );
  });

  it('a refused logout-everywhere stays, says why, and is not retried', async () => {
    jest
      .mocked(authApi.logoutAll)
      .mockRejectedValue(
        new AuthApiError('AbotSari is temporarily unavailable.', 503),
      );
    open('logout-all');
    expect(
      await screen.findByText('AbotSari is temporarily unavailable.'),
    ).toBeOnTheScreen();
    expect(authApi.logoutAll).toHaveBeenCalledTimes(1);
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('an unknown logout-everywhere asks the server: a 401 means it worked', async () => {
    jest.mocked(authApi.logoutAll).mockRejectedValue(failure(0));
    jest.mocked(authApi.account).mockRejectedValue(failure(401));
    open('logout-all');
    await waitFor(() =>
      expect(mockLogout).toHaveBeenCalledWith(
        expect.objectContaining({ revoked: true }),
      ),
    );
    expect(authApi.logoutAll).toHaveBeenCalledTimes(1);
  });

  it('an unknown logout-everywhere the account outlived did not happen', async () => {
    jest.mocked(authApi.logoutAll).mockRejectedValue(failure(0));
    open('logout-all');
    expect(
      await screen.findByText('You weren’t logged out. Nothing changed.'),
    ).toBeOnTheScreen();
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('when the check fails too, it only offers to check again, never to resend', async () => {
    jest.mocked(authApi.logoutAll).mockRejectedValue(failure(0));
    jest.mocked(authApi.account).mockRejectedValue(failure(0));
    open('logout-all');
    expect(
      await screen.findByText('We couldn’t confirm what happened'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('leave-confirm')).toBeNull();
    jest.mocked(authApi.account).mockRejectedValue(failure(401));
    fireEvent.press(screen.getByTestId('check-again'));
    await waitFor(() => expect(mockLogout).toHaveBeenCalled());
    expect(authApi.logoutAll).toHaveBeenCalledTimes(1);
  });

  it('close-account: confirmed, it closes and goes to Welcome', async () => {
    jest.mocked(authApi.deactivate).mockResolvedValue({} as never);
    mount(<AccountScreen />);
    fireEvent.press(screen.getByTestId('close-account'));
    expect(screen.getByText('Close your account?')).toBeOnTheScreen();
    expect(
      screen.getByText('You won’t be able to sign in with maria@example.com.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('leave-confirm'));
    await waitFor(() =>
      expect(mockLogout).toHaveBeenCalledWith({
        revoked: true,
        welcome: true,
        notice: undefined,
      }),
    );
  });

  it('close-account-closing: both buttons lock while it is in flight', async () => {
    const request = held<never>();
    jest.mocked(authApi.deactivate).mockReturnValue(request.promise);
    open('close-account');
    expect(
      await screen.findByRole('button', {
        name: 'Closing account…, in progress',
      }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Keep my account' }),
    ).toBeDisabled();
    await act(async () => request.settle({} as never));
  });

  it('close-account-blocked: one plain line per reason, never the raw name', async () => {
    jest.mocked(authApi.deactivate).mockRejectedValue(
      failure(409, {
        code: 'ACCOUNT_DEACTIVATION_BLOCKED',
        reasons: ['non_terminal_bookings', 'held_parcels', 'something_new'],
      }),
    );
    open('close-account');
    expect(
      await screen.findByText('Finish these before closing'),
    ).toBeOnTheScreen();
    expect(screen.getByText('A booking isn’t finished yet')).toBeOnTheScreen();
    expect(
      screen.getByText('A store is still holding a parcel for you'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Something on your account is still open'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/non_terminal_bookings|held_parcels/)).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Go to bookings' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/shopper/home');
    expect(router.push).toHaveBeenCalledWith('/shopper/bookings');
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('an unknown close is settled by the account: inactive means closed', async () => {
    jest.mocked(authApi.deactivate).mockRejectedValue(failure(0));
    jest.mocked(authApi.account).mockRejectedValue(failure(403));
    open('close-account');
    await waitFor(() =>
      expect(mockLogout).toHaveBeenCalledWith(
        expect.objectContaining({ welcome: true }),
      ),
    );
    expect(authApi.deactivate).toHaveBeenCalledTimes(1);
  });
});
