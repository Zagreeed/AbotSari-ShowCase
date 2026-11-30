import { fireEvent, render, screen } from '@testing-library/react-native';
import Constants from 'expo-constants';
import { MapBoundary } from '@/features/discovery/map-boundary';
import type { DiscoveryMapProps } from '@/features/discovery/map-types';

jest.mock('@/features/discovery/native-map', () => {
  throw new Error('Native map is missing');
});
const props: DiscoveryMapProps = {
  center: [121.062, 14.616],
  cameraRevision: 0,
  stores: [],
  selectedId: null,
  location: null,
  padding: { top: 0, bottom: 0, left: 0, right: 0 },
  onSelect: jest.fn(),
  onSettle: jest.fn(),
};
const originalKey = process.env.EXPO_PUBLIC_MAPTILER_API_KEY;
const originalRuntime = Constants.executionEnvironment;
afterEach(() => {
  if (originalKey === undefined)
    delete process.env.EXPO_PUBLIC_MAPTILER_API_KEY;
  else process.env.EXPO_PUBLIC_MAPTILER_API_KEY = originalKey;
  Constants.executionEnvironment = originalRuntime;
  jest.restoreAllMocks();
});
it('renders missing configuration without importing native maps', () => {
  Constants.executionEnvironment =
    'bare' as typeof Constants.executionEnvironment;
  delete process.env.EXPO_PUBLIC_MAPTILER_API_KEY;
  render(<MapBoundary {...props} />);
  expect(
    screen.getByText(/The map isn’t available right now/),
  ).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Retry map' }));
  expect(screen.getByTestId('map-recovery')).toBeOnTheScreen();
});
it('renders an Expo Go explanation even when a key is present', () => {
  Constants.executionEnvironment =
    'storeClient' as typeof Constants.executionEnvironment;
  process.env.EXPO_PUBLIC_MAPTILER_API_KEY = 'test-key';
  render(<MapBoundary {...props} />);
  expect(screen.getByText(/The map needs the AbotSari app/)).toBeOnTheScreen();
});
it('catches native module failure after a supported route import and allows retry', async () => {
  Constants.executionEnvironment =
    'bare' as typeof Constants.executionEnvironment;
  process.env.EXPO_PUBLIC_MAPTILER_API_KEY = 'test-key';
  jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<MapBoundary {...props} />);
  expect(await screen.findByText(/The map couldn’t load/)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Retry map' }));
  expect(await screen.findByText(/The map couldn’t load/)).toBeOnTheScreen();
});
