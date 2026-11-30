import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { useStackOptions } from '@/lib/use-stack-options';

afterEach(() => jest.restoreAllMocks());

it('uses the softer transition and responds to reduced-motion changes', async () => {
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);
  let onChange: ((enabled: boolean) => void) | undefined;
  const remove = jest.fn();
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((_name, handler) => {
      onChange = handler as unknown as (enabled: boolean) => void;
      return { remove } as unknown as ReturnType<
        typeof AccessibilityInfo.addEventListener
      >;
    });
  const { result, unmount } = renderHook(useStackOptions);
  await waitFor(() =>
    expect(result.current.animation).toBe('fade_from_bottom'),
  );
  act(() => onChange?.(true));
  expect(result.current.animation).toBe('none');
  unmount();
  expect(remove).toHaveBeenCalled();
});

it('slides the account pages and still honours reduced motion', async () => {
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);
  let onChange: ((enabled: boolean) => void) | undefined;
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((_name, handler) => {
      onChange = handler as unknown as (enabled: boolean) => void;
      return { remove: jest.fn() } as unknown as ReturnType<
        typeof AccessibilityInfo.addEventListener
      >;
    });
  const { result } = renderHook(() => useStackOptions('auth'));
  await waitFor(() => expect(result.current.animation).toBe('ios_from_right'));
  act(() => onChange?.(true));
  expect(result.current.animation).toBe('none');
});

it('does not let a delayed initial setting override a newer accessibility preference', async () => {
  let resolve: ((enabled: boolean) => void) | undefined;
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  let onChange: ((enabled: boolean) => void) | undefined;
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((_name, handler) => {
      onChange = handler as unknown as (enabled: boolean) => void;
      return { remove: jest.fn() } as unknown as ReturnType<
        typeof AccessibilityInfo.addEventListener
      >;
    });
  const { result } = renderHook(useStackOptions);
  act(() => onChange?.(true));
  await act(async () => resolve?.(false));
  expect(result.current.animation).toBe('none');
});
