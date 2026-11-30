import { act, renderHook } from '@testing-library/react-native';
import {
  Keyboard,
  type ScrollView,
  type TextInput,
  type View,
} from 'react-native';
import { useParcelKeyboard } from '@/features/booking/use-parcel-keyboard';

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('moves focus through visible inputs and dismisses only after notes', () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  const { result } = renderHook(() => useParcelKeyboard('2:0', true));
  const nodes = Object.fromEntries(
    ['codAmount', 'courier', 'tracking', 'description', 'notes'].map((key) => [
      key,
      { focus: jest.fn(), blur: jest.fn() },
    ]),
  );
  for (const [field, node] of Object.entries(nodes)) {
    result.current.registerInput(
      field as 'courier',
      node as unknown as TextInput,
    );
  }
  dismiss.mockClear();
  for (const [current, next] of [
    ['codAmount', 'courier'],
    ['courier', 'tracking'],
    ['tracking', 'description'],
    ['description', 'notes'],
  ]) {
    act(() => result.current.nextInput(current as 'courier'));
    expect(nodes[next!]!.focus).toHaveBeenCalledTimes(1);
  }
  expect(dismiss).not.toHaveBeenCalled();
  act(() => result.current.nextInput('notes'));
  expect(nodes.notes!.blur).toHaveBeenCalledTimes(1);
  expect(dismiss).toHaveBeenCalledTimes(1);
});

it('reveals the entire field and error above the measured viewport and keyboard', () => {
  jest
    .spyOn(Keyboard, 'metrics')
    .mockReturnValue({ screenY: 650, screenX: 0, width: 390, height: 250 });
  const { result } = renderHook(() => useParcelKeyboard('2:0', true));
  const scrollTo = jest.fn();
  const measureInWindow = jest.fn((callback) => callback(0, 80, 390, 500));
  result.current.scrollRef.current = {
    getNativeScrollRef: () => ({ measureInWindow }),
    scrollTo,
  } as unknown as ScrollView;
  result.current.registerControl('courier', {
    measureInWindow: (callback: (...args: number[]) => void) =>
      callback(16, 700, 358, 130),
  } as View);
  act(() => result.current.onFocus('courier'));
  act(() => jest.runOnlyPendingTimers());
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 266, animated: false });
  // A smaller visible area after opening a taller keyboard must reveal again.
  measureInWindow.mockImplementation((callback) => callback(0, 80, 390, 400));
  act(() => result.current.reveal());
  act(() => jest.runOnlyPendingTimers());
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 632, animated: false });
});

it('does not scroll a field that already fits, or apply stale measurements after switching parcels', () => {
  const { result, rerender } = renderHook(
    ({ page }: { page: string }) => useParcelKeyboard(page, true),
    { initialProps: { page: '2:0' } },
  );
  const scrollTo = jest.fn();
  let pending:
    ((x: number, y: number, w: number, h: number) => void) | undefined;
  result.current.scrollRef.current = {
    getNativeScrollRef: () => ({
      measureInWindow: (callback: typeof pending) => {
        pending = callback;
      },
    }),
    scrollTo,
  } as unknown as ScrollView;
  result.current.registerControl('tracking', {
    measureInWindow: (callback: (...args: number[]) => void) =>
      callback(16, 150, 358, 100),
  } as View);
  act(() => result.current.onFocus('tracking'));
  act(() => jest.runOnlyPendingTimers());
  pending!(0, 80, 390, 500);
  expect(scrollTo).not.toHaveBeenCalled();
  act(() => result.current.reveal());
  act(() => jest.runOnlyPendingTimers());
  rerender({ page: '2:1' });
  pending!(0, 80, 390, 100);
  expect(scrollTo).not.toHaveBeenCalled();
});

it('shows the decimal keyboard fallback only for the active parcel amount', () => {
  const listeners: Record<string, () => void> = {};
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    listeners[name] = callback as () => void;
    return { remove: jest.fn() } as unknown as ReturnType<
      typeof Keyboard.addListener
    >;
  });
  const { result, rerender } = renderHook(
    ({ page }: { page: string }) => useParcelKeyboard(page, true),
    { initialProps: { page: '2:0' } },
  );
  act(() => {
    result.current.onFocus('codAmount');
    listeners.keyboardDidShow!();
  });
  expect(result.current.showAmountNext).toBe(true);
  rerender({ page: '2:1' });
  expect(result.current.showAmountNext).toBe(false);
  act(() => {
    result.current.onFocus('codAmount');
    listeners.keyboardDidHide!();
  });
  expect(result.current.showAmountNext).toBe(false);
});

it('leaves the scroll to the keyboard-aware screen while the keyboard is up', () => {
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
  const { result } = renderHook(() => useParcelKeyboard('2:0', true));
  const scrollTo = jest.fn();
  result.current.scrollRef.current = {
    getNativeScrollRef: () => ({
      measureInWindow: (callback: (...args: number[]) => void) =>
        callback(0, 80, 390, 400),
    }),
    scrollTo,
  } as unknown as ScrollView;
  result.current.registerControl('notes', {
    measureInWindow: (callback: (...args: number[]) => void) =>
      callback(16, 700, 358, 130),
  } as View);
  act(() => result.current.onFocus('notes'));
  act(() => jest.runOnlyPendingTimers());
  expect(scrollTo).not.toHaveBeenCalled();
});
