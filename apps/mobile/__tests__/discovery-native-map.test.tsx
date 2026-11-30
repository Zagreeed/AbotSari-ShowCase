import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { LogManager, MapProps } from '@maplibre/maplibre-react-native';
import NativeMap from '@/features/discovery/native-map';
import { markerScale } from '@/features/discovery/store-marker';
import { fixtureStores, FIXTURE_CENTER } from '../test-fixtures/stores';
import { nearbyStores } from '@/features/discovery/discovery-state';
import type { DiscoveryMapProps } from '@/features/discovery/map-types';
const mockEaseTo = jest.fn();
let mockMapProps: MapProps;
let mockLogHandler: Parameters<typeof LogManager.onLog>[0];
jest.mock('@maplibre/maplibre-react-native', () => {
  const React = require('react');
  const { View, Pressable } = require('react-native');
  return {
    LogManager: {
      onLog: jest.fn((handler) => {
        mockLogHandler = handler;
      }),
    },
    Map: (props: MapProps) => {
      mockMapProps = props;
      return <View testID="native-map">{props.children}</View>;
    },
    Camera: ({ ref }: { ref: React.Ref<unknown> }) => {
      React.useImperativeHandle(ref, () => ({ easeTo: mockEaseTo }));
      return null;
    },
    Marker: (props: Record<string, unknown>) => <Pressable {...props} />,
  };
});
const props: DiscoveryMapProps = {
  center: FIXTURE_CENTER,
  cameraRevision: 0,
  stores: nearbyStores(fixtureStores, FIXTURE_CENTER, FIXTURE_CENTER, []),
  selectedId: null,
  location: null,
  padding: { top: 200, bottom: 300, left: 24, right: 24 },
  onSelect: jest.fn(),
  onSettle: jest.fn(),
};
const originalKey = process.env.EXPO_PUBLIC_MAPTILER_API_KEY;
beforeEach(() => {
  process.env.EXPO_PUBLIC_MAPTILER_API_KEY = 'test-key';
  jest.clearAllMocks();
});
afterEach(() => {
  jest.restoreAllMocks();
  if (originalKey === undefined)
    delete process.env.EXPO_PUBLIC_MAPTILER_API_KEY;
  else process.env.EXPO_PUBLIC_MAPTILER_API_KEY = originalKey;
});
it('loads the v11 named API with texture rendering, camera padding and real marker coordinates', async () => {
  const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({ version: 8, sources: {}, layers: [] }),
  } as unknown as Response);
  const { rerender } = render(<NativeMap {...props} />);
  await screen.findByTestId('native-map');
  expect(fetchSpy).toHaveBeenCalledWith(
    expect.stringContaining('/streets-v4/style.json'),
    expect.objectContaining({ signal: expect.anything() }),
  );
  expect(mockMapProps.androidView).toBe('texture');
  act(() =>
    mockMapProps.onDidFinishLoadingMap?.({ nativeEvent: null } as never),
  );
  expect(mockEaseTo).toHaveBeenCalledWith(
    expect.objectContaining({
      center: FIXTURE_CENTER,
      padding: props.padding,
      duration: 0,
    }),
  );
  const marker = screen.getByRole('button', { name: /Select Aling Nena/ });
  expect(marker.props.lngLat).toEqual([121.0631, 14.6164]);
  fireEvent.press(marker, { stopPropagation: jest.fn() });
  expect(props.onSelect).toHaveBeenCalledWith('aling-nena');
  rerender(
    <NativeMap
      {...props}
      stores={[props.stores[1]!]}
      selectedId={props.stores[1]!.id}
    />,
  );
  expect(
    screen.queryByRole('button', { name: /Select Aling Nena/ }),
  ).toBeNull();
  act(() =>
    mockMapProps.onRegionDidChange?.({
      nativeEvent: { userInteraction: false, center: [122, 15] },
    } as never),
  );
  expect(props.onSettle).not.toHaveBeenCalled();
  act(() =>
    mockMapProps.onRegionDidChange?.({
      nativeEvent: { userInteraction: true, center: [122, 15] },
    } as never),
  );
  expect(props.onSettle).toHaveBeenCalledWith([122, 15]);
});
it('scales pins down as the map zooms out, never past their drawn size', () => {
  expect(markerScale(12, false)).toBeCloseTo(0.55);
  expect(markerScale(15.5, false)).toBeCloseTo(0.85);
  expect(markerScale(20, false)).toBe(1);
  expect(markerScale(10, true)).toBeCloseTo(0.85);
});

it('provides retry on style failure and aborts requests on unmount', async () => {
  const fetchSpy = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce({ ok: false } as Response)
    .mockImplementation(() => new Promise(() => {}));
  const { unmount } = render(<NativeMap {...props} />);
  fireEvent.press(await screen.findByRole('button', { name: 'Retry map' }));
  await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
  const signal = fetchSpy.mock.calls[1]![1]!.signal!;
  unmount();
  expect(signal.aborted).toBe(true);
});

const glyphFailure = {
  level: 'error' as const,
  tag: 'Mbgl',
  message:
    '{TextureViewRend}[Style]: Failed to load glyph range 8448-8703 for font stack Roboto Condensed Medium,Noto Sans Regular:( Connection reset)',
};

it('retries interrupted label downloads once, preserves repeated failure, and supports manual recovery', async () => {
  jest.useFakeTimers();
  try {
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ version: 8, sources: {}, layers: [] }),
    } as unknown as Response);
    render(<NativeMap {...props} />);
    await screen.findByTestId('native-map');
    const firstMap = mockMapProps;
    act(() => firstMap.onDidFinishLoadingMap?.({ nativeEvent: null } as never));
    expect(mockLogHandler).toEqual(expect.any(Function));
    act(() => {
      expect(mockLogHandler(glyphFailure)).toBe(true);
      expect(mockLogHandler(glyphFailure)).toBe(true);
    });
    expect(
      screen.getByText('Map labels were interrupted. Retrying…'),
    ).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    act(() => {
      // A late event from the destroyed map must not complete the new attempt.
      firstMap.onDidFinishLoadingMap?.({ nativeEvent: null } as never);
    });
    expect(screen.getByLabelText('Loading map')).toBeOnTheScreen();
    act(() => {
      expect(mockLogHandler(glyphFailure)).toBe(true);
      mockMapProps.onDidFinishLoadingMap?.({ nativeEvent: null } as never);
    });
    expect(
      screen.getByText(
        'Some map labels could not download. Check your connection and retry.',
      ),
    ).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    fireEvent.press(screen.getByRole('button', { name: 'Retry map' }));
    await act(async () => {});
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    act(() =>
      mockMapProps.onDidFinishLoadingMap?.({ nativeEvent: null } as never),
    );
    expect(screen.queryByRole('button', { name: 'Retry map' })).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

it('leaves unrelated native errors visible and cancels queued glyph recovery on unmount', async () => {
  jest.useFakeTimers();
  try {
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ version: 8, sources: {}, layers: [] }),
    } as unknown as Response);
    const { unmount } = render(<NativeMap {...props} />);
    await screen.findByTestId('native-map');
    expect(mockLogHandler).toEqual(expect.any(Function));
    expect(
      mockLogHandler({ ...glyphFailure, message: 'Invalid style layer' }),
    ).toBe(false);
    expect(
      mockLogHandler({
        ...glyphFailure,
        message: glyphFailure.message.replace(
          'Connection reset',
          'HTTP 401 Unauthorized',
        ),
      }),
    ).toBe(false);
    // A pan cancels glyph requests the new view no longer needs: handled quietly, no reload.
    expect(
      mockLogHandler({
        ...glyphFailure,
        message: glyphFailure.message.replace('Connection reset', 'Canceled'),
      }),
    ).toBe(true);
    expect(
      mockLogHandler({
        ...glyphFailure,
        message: glyphFailure.message.replace(
          'Connection reset',
          'stream was reset: CANCEL',
        ),
      }),
    ).toBe(true);
    expect(
      screen.queryByText('Map labels were interrupted. Retrying…'),
    ).toBeNull();
    act(() => {
      expect(mockLogHandler(glyphFailure)).toBe(true);
    });
    unmount();
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(mockLogHandler(glyphFailure)).toBe(false);
  } finally {
    jest.useRealTimers();
  }
});
