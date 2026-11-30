import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Redirect, router } from 'expo-router';
import { foregroundLocation } from '@/features/discovery/location';
import type { DiscoveryMapProps } from '@/features/discovery/map-types';
import { PinPickerScreen } from '@/features/store-owner/pin-picker-screen';
import { useAlertStore } from '@/stores/alert-store';
import { usePinPickerStore } from '@/stores/pin-picker-store';

jest.mock('expo-router', () => ({
  Redirect: jest.fn(() => null),
  router: { back: jest.fn(), push: jest.fn() },
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ actor: 'store-owner' }),
}));
jest.mock('@/features/discovery/geocoding', () => ({
  geocode: jest.fn().mockResolvedValue([{ label: 'Sambag I, Cebu City' }]),
}));
jest.mock('@/features/discovery/location', () => ({
  foregroundLocation: jest.fn(),
}));
let mockMap: DiscoveryMapProps;
jest.mock('@/features/discovery/map-boundary', () => ({
  MapBoundary: (props: DiscoveryMapProps) => {
    mockMap = props;
    return null;
  },
}));

const start: [number, number] = [123.9, 10.3];
const onConfirm = jest.fn();
const open = () =>
  usePinPickerStore.getState().open({ start, placed: false, onConfirm });

beforeEach(() => {
  jest.clearAllMocks();
  usePinPickerStore.getState().close();
  useAlertStore.setState(useAlertStore.getInitialState());
});

it('goes back to the details when nothing asked for a pin', () => {
  render(<PinPickerScreen />);
  expect(jest.mocked(Redirect).mock.calls.at(-1)?.[0]).toEqual({
    href: '/store-owner/application/details',
  });
});

it('returns the settled centre and its place name on confirm, then closes', async () => {
  open();
  render(<PinPickerScreen />);
  expect(mockMap.center).toEqual(start);
  await act(async () => mockMap.onSettle([124, 10.4]));
  // A pan never moves the camera back: the map's centre prop stays where it opened.
  expect(mockMap.center).toEqual(start);
  expect(await screen.findByText('Near Sambag I, Cebu City')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Set pin here' }));
  expect(onConfirm).toHaveBeenCalledWith([124, 10.4], 'Sambag I, Cebu City');
  expect(router.back).toHaveBeenCalled();
  expect(usePinPickerStore.getState().request).toBeNull();
});

it('leaves the pin as it was when the owner backs out', () => {
  open();
  render(<PinPickerScreen />);
  fireEvent.press(screen.getByRole('button', { name: /back/i }));
  expect(onConfirm).not.toHaveBeenCalled();
  expect(router.back).toHaveBeenCalled();
});

it('moves the map to the owner, or says why it cannot', async () => {
  open();
  render(<PinPickerScreen />);
  const revision = mockMap.cameraRevision;
  jest
    .mocked(foregroundLocation)
    .mockResolvedValueOnce({ status: 'ready', coordinate: [125, 11] } as never);
  await act(async () =>
    fireEvent.press(
      screen.getByRole('button', { name: 'Use my current location' }),
    ),
  );
  expect(mockMap.center).toEqual([125, 11]);
  expect(mockMap.cameraRevision).toBe(revision + 1);

  jest
    .mocked(foregroundLocation)
    .mockResolvedValueOnce({ status: 'denied' } as never);
  await act(async () =>
    fireEvent.press(
      screen.getByRole('button', { name: 'Use my current location' }),
    ),
  );
  // Refused: the map still works by hand, so it says so on the map and offers no locate button.
  expect(screen.getByText('Location is off')).toBeOnTheScreen();
  expect(
    screen.queryByRole('button', { name: 'Use my current location' }),
  ).toBeNull();
});

it('holds Set pin here while the map is still moving', async () => {
  open();
  render(<PinPickerScreen />);
  await act(async () => mockMap.onMoving?.());
  expect(screen.getByRole('button', { name: 'Set pin here' })).toBeDisabled();
  await act(async () => mockMap.onSettle([124, 10.4]));
  expect(screen.getByRole('button', { name: 'Set pin here' })).toBeEnabled();
});

it('finds the phone as it opens when the details step asked for it', async () => {
  jest
    .mocked(foregroundLocation)
    .mockResolvedValueOnce({ status: 'ready', coordinate: [125, 11] } as never);
  usePinPickerStore
    .getState()
    .open({ start, placed: false, locate: true, onConfirm });
  render(<PinPickerScreen />);
  await act(async () => {});
  expect(foregroundLocation).toHaveBeenCalledTimes(1);
  expect(mockMap.center).toEqual([125, 11]);
});
