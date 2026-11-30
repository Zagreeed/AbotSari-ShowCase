import { render, screen } from '@testing-library/react-native';
import { View } from 'react-native';
import { DeadlinePill } from '@/features/booking/payment-ui';

// The payment clock is the second instance of DESIGN_SYSTEM.md's waiting-state exception, and the
// whole justification for letting it loop is that it stops when the state does. This file pins the
// states where it must not be turning, and that removing it costs no information.
//
// jest.setup.ts turns reduced motion on globally, so overriding it needs its own module registry
// and therefore its own file. Mock factories stay plain data: requiring react-native inside one
// trips nativewind's babel transform, which jest.mock does not allow.
const mockMotion = { reduced: false };
jest.mock('react-native-reanimated', () => ({
  useReducedMotion: () => mockMotion.reduced,
}));

function mockLottie({ testID }: { testID?: string }) {
  return <View testID={testID} />;
}
jest.mock('@/features/booking/booking-lottie', () => ({
  __esModule: true,
  default: mockLottie,
}));

const at = (minutes: number) =>
  new Date(Date.now() + minutes * 60000).toISOString();

// The badge is decorative and hidden from assistive technology, so finding it has to opt into
// hidden elements. A default query matching it would itself be the bug.
const hidden = { includeHiddenElements: true } as const;
const animating = () => screen.queryByTestId('payment-clock-animation', hidden);

beforeEach(() => {
  mockMotion.reduced = false;
});

it('turns the clock only while the shopper is the one waiting', async () => {
  // An open window: the wait is real, and it is theirs.
  render(<DeadlinePill booking={{ payment_due_at: at(20) } as never} />);
  await screen.findByTestId('payment-clock-animation', hidden);

  // Closed: there is nothing left to wait for.
  screen.rerender(
    <DeadlinePill booking={{ payment_due_at: at(-1) } as never} />,
  );
  expect(animating()).toBeNull();
  expect(screen.getByText('Payment window closed')).toBeOnTheScreen();

  // Paused for owner review: the timer itself has stopped.
  screen.rerender(
    <DeadlinePill
      booking={
        {
          payment_due_at: at(20),
          payment_review_paused_at: new Date().toISOString(),
        } as never
      }
    />,
  );
  expect(animating()).toBeNull();

  // Submitted: the window is still open, but the wait has moved to the store owner, and
  // EvidenceStatusPanel is what depicts that.
  screen.rerender(
    <DeadlinePill booking={{ payment_due_at: at(20) } as never} settled />,
  );
  expect(animating()).toBeNull();
});

it('falls back to the static icon under reduced motion without losing the deadline', () => {
  mockMotion.reduced = true;
  render(<DeadlinePill booking={{ payment_due_at: at(20) } as never} />);
  expect(animating()).toBeNull();
  // The state has to survive the animation being gone: the label is what carries it, never the
  // clock, which is why the clock can be dropped entirely.
  expect(screen.getByText(/^Pay within /)).toBeOnTheScreen();
  expect(screen.getByText(/Payment window ends/)).toBeOnTheScreen();
});

it('counts down the correction window when the server opened one', () => {
  render(
    <DeadlinePill
      booking={
        { payment_due_at: at(-5), payment_correction_due_at: at(10) } as never
      }
    />,
  );
  // The original window has passed, but the server reopened a correction window, and that is
  // the one the shopper is now working against.
  expect(screen.getByText(/^Pay within /)).toBeOnTheScreen();
  expect(screen.getByText(/Correction window ends/)).toBeOnTheScreen();
});
