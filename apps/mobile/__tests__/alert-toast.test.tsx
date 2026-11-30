import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AlertToast } from '@/components/ui/alert-toast';
import { useAlertStore, warn } from '@/stores/alert-store';
import { theme } from '@/theme/tokens';

// jest.setup.ts reports reduced motion, so this is the static-mark path: the notice has to read
// exactly the same without the animation, which is the whole point of the fallback.
const problem = 'Enter the actual amount transferred.';

beforeEach(() => {
  jest.useFakeTimers();
  useAlertStore.getState().dismiss();
});
afterEach(() => jest.useRealTimers());

it('says nothing until something is raised', () => {
  render(<AlertToast />);
  expect(screen.queryByText(problem)).toBeNull();
});

it('names the problem and then takes itself away', () => {
  render(<AlertToast />);
  act(() => warn(problem));
  expect(screen.getByText(problem)).toBeOnTheScreen();
  act(() => jest.advanceTimersByTime(theme.motion.toast));
  expect(screen.queryByText(problem)).toBeNull();
});

it('closes early when the person dismisses it', () => {
  render(<AlertToast />);
  act(() => warn(problem));
  fireEvent.press(screen.getByTestId('alert-close'));
  expect(screen.queryByText(problem)).toBeNull();
});

it('restarts for the same problem raised twice', () => {
  render(<AlertToast />);
  act(() => warn(problem));
  act(() => jest.advanceTimersByTime(theme.motion.toast - 100));
  act(() => warn(problem));
  // The second raise resets the dwell rather than inheriting what was left of the first.
  act(() => jest.advanceTimersByTime(theme.motion.toast - 100));
  expect(screen.getByText(problem)).toBeOnTheScreen();
  act(() => jest.advanceTimersByTime(100));
  expect(screen.queryByText(problem)).toBeNull();
});

// A notice that names something still unanswered has to wait for the person: the control it is
// about is usually the one it is covering, and 2.4 seconds is long enough to miss.
it('waits when the problem is still unanswered', () => {
  render(<AlertToast />);
  act(() => warn(problem, { sticky: true }));
  act(() => jest.advanceTimersByTime(theme.motion.toast * 10));
  expect(screen.getByText(problem)).toBeOnTheScreen();
});

it('still closes a waiting notice every way it can be closed', () => {
  const { unmount } = render(<AlertToast />);
  act(() => warn(problem, { sticky: true }));
  fireEvent.press(screen.getByTestId('alert-close'));
  expect(screen.queryByText(problem)).toBeNull();

  act(() => warn(problem, { sticky: true }));
  fireEvent.press(screen.getByTestId('alert-scrim'));
  expect(screen.queryByText(problem)).toBeNull();
  unmount();
});

it('answers the notice and closes it in one press', () => {
  const onPress = jest.fn();
  render(<AlertToast />);
  act(() =>
    warn(problem, {
      sticky: true,
      action: { label: 'Take me there', onPress },
    }),
  );
  fireEvent.press(screen.getByRole('button', { name: 'Take me there' }));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(problem)).toBeNull();
});

it('leaves no action behind for the next notice', () => {
  render(<AlertToast />);
  act(() =>
    warn(problem, {
      sticky: true,
      action: { label: 'Take me there', onPress: jest.fn() },
    }),
  );
  fireEvent.press(screen.getByTestId('alert-close'));
  act(() => warn('Select one service-fee payment method.'));
  expect(screen.queryByRole('button', { name: 'Take me there' })).toBeNull();
  expect(useAlertStore.getState().sticky).toBe(false);
});
