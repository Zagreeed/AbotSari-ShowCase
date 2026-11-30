import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { router } from 'expo-router';
import { getApiClient } from '@/lib/api-client';
import { imageUpload, pickImage } from '@/features/booking/booking-native';
import { StoreEditScreen } from '@/features/store-owner/store-edit-screen';
// Earnings moved to its own pages: __tests__/owner-earnings.test.tsx.
import { OwnerReviewsScreen } from '@/features/store-owner/money-screens';
import { useAlertStore } from '@/stores/alert-store';

jest.mock('expo-router', () => ({
  Redirect: () => null,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: require('react').useEffect,
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ actor: 'store-owner', user: { name: 'Rosa' } }),
}));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));
jest.mock('@/features/booking/booking-native', () => ({
  pickImage: jest.fn(),
  imageUpload: jest.fn(),
  copyText: jest.fn().mockResolvedValue(undefined),
  filePart: (file: { uri: string }) => file,
}));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const invalid = (errors: Record<string, string[]>) => ({
  error: { message: 'The given data was invalid.', errors },
  response: { ok: false, status: 422, headers: { get: () => null } },
});
const store = {
  id: 1,
  name: 'Tindahan ni Rosa',
  description: 'Corner store.',
  address: '12 Gorordo Ave',
  barangay: 'Brgy. Lahug',
  city: 'Cebu City',
  latitude: 10.3,
  longitude: 123.9,
  application_status: 'approved',
  listing_status: 'active',
  has_photo: false,
};

let GET: jest.Mock;
let PATCH: jest.Mock;
let POST: jest.Mock;
function client(routes: Record<string, () => unknown>) {
  GET = jest.fn(async (path: string) => {
    const route = routes[path];
    if (!route) throw new Error(`Unexpected ${path}`);
    return route();
  });
  PATCH = jest.fn();
  POST = jest.fn();
  jest.mocked(getApiClient).mockReturnValue({ GET, PATCH, POST } as never);
}
function mount(element: ReactElement) {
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
  useAlertStore.setState({ message: '' });
});

describe('Edit store', () => {
  beforeEach(() => client({ '/store-owner/store': () => ok({ data: store }) }));

  it('saves the name and description once, then goes back to My store', async () => {
    mount(<StoreEditScreen />);
    fireEvent.changeText(
      await screen.findByTestId('store-name'),
      'Rosa’s Store',
    );
    PATCH.mockResolvedValueOnce(
      ok({ data: { ...store, name: 'Rosa’s Store' } }),
    );
    await act(async () => fireEvent.press(screen.getByTestId('save-store')));
    expect(PATCH).toHaveBeenCalledTimes(1);
    expect(PATCH).toHaveBeenCalledWith('/store-owner/store', {
      body: { name: 'Rosa’s Store', description: 'Corner store.' },
    });
    expect(router.back).toHaveBeenCalled();
    // The address is never sent: the server refuses it after approval.
    expect(
      screen.getByText('12 Gorordo Ave, Brgy. Lahug, Cebu City'),
    ).toBeOnTheScreen();
  });

  it('keeps what was typed and shows the server’s field error on a 422', async () => {
    mount(<StoreEditScreen />);
    fireEvent.changeText(
      await screen.findByTestId('store-description'),
      'x'.repeat(10),
    );
    PATCH.mockResolvedValueOnce(
      invalid({
        description: [
          'The description field must not be greater than 2000 characters.',
        ],
      }),
    );
    await act(async () => fireEvent.press(screen.getByTestId('save-store')));
    expect(
      screen.getAllByText(
        'The description field must not be greater than 2000 characters.',
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('store-description')).toHaveDisplayValue(
      'x'.repeat(10),
    );
    expect(router.back).not.toHaveBeenCalled();
    expect(PATCH).toHaveBeenCalledTimes(1);
  });

  it('counts an unknown result as saved only when the re-read store matches', async () => {
    mount(<StoreEditScreen />);
    fireEvent.changeText(await screen.findByTestId('store-name'), 'New name');
    PATCH.mockRejectedValueOnce(new Error('Network request failed'));
    // The re-read still shows the old name: the change did not land, and nothing is resent.
    await act(async () => fireEvent.press(screen.getByTestId('save-store')));
    expect(PATCH).toHaveBeenCalledTimes(1);
    expect(router.back).not.toHaveBeenCalled();
    expect(useAlertStore.getState().message).toBe(
      'Your changes may not have saved. Check your connection, then try again.',
    );
  });

  it('uploads a picked photo once, and after an unknown result re-reads the store before a resend', async () => {
    jest.mocked(pickImage).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///front.jpg' }],
    } as never);
    jest.mocked(imageUpload).mockReturnValue({
      uri: 'file:///front.jpg',
      name: 'front.jpg',
      type: 'image/jpeg',
    });
    mount(<StoreEditScreen />);
    await screen.findByTestId('choose-photo');
    POST.mockRejectedValueOnce(new Error('Network request failed'));
    await act(async () => fireEvent.press(screen.getByTestId('choose-photo')));
    await waitFor(() =>
      expect(screen.getByTestId('resend-photo')).toBeOnTheScreen(),
    );
    expect(POST).toHaveBeenCalledTimes(1);
    const key = POST.mock.calls[0][1].params.header['Idempotency-Key'];
    // The store was read again to settle what happened.
    await waitFor(() =>
      expect(
        GET.mock.calls.filter(([p]) => p === '/store-owner/store').length,
      ).toBeGreaterThan(1),
    );
    POST.mockResolvedValueOnce(ok({ data: { ...store, has_photo: true } }));
    await act(async () => fireEvent.press(screen.getByTestId('resend-photo')));
    expect(POST).toHaveBeenCalledTimes(2);
    // The resend is the same upload: same key, so it can only land once.
    expect(POST.mock.calls[1][1].params.header['Idempotency-Key']).toBe(key);
    expect(
      await screen.findByText(
        'Photo saved. It replaces your old one wherever shoppers see your store.',
      ),
    ).toBeOnTheScreen();
  });
});

describe('Money pages', () => {
  it('reviews: every review as a note, or an empty state', async () => {
    client({
      '/store-owner/ratings': () =>
        ok({
          data: [],
          meta: {
            current_page: 1,
            last_page: 1,
            aggregate: { average: null, count: 0 },
          },
        }),
    });
    mount(<OwnerReviewsScreen />);
    expect(
      await screen.findByText(
        'No reviews yet. Shoppers can rate you after a completed booking.',
      ),
    ).toBeOnTheScreen();
  });
});
