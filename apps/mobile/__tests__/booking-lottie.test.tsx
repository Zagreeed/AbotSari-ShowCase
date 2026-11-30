import { render } from '@testing-library/react-native';
import BookingLottie from '@/features/booking/booking-lottie';

// booking-lottie is the one module that touches native Lottie, so it needs its own registry and a
// stand-in for the native view. The mock records props instead of rendering: what is under test is
// the per-kind playback wiring, which nothing else asserts.
//
// The factory stays free of react-native imports — requiring it inside one trips nativewind's babel
// transform, which jest.mock does not allow.
const mockCalls: Record<string, unknown>[] = [];
jest.mock('lottie-react-native', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    mockCalls.push(props);
    return null;
  },
}));

beforeEach(() => {
  mockCalls.length = 0;
});

const last = () => mockCalls[mockCalls.length - 1]!;

it('loops only the compositions that depict a wait', () => {
  // A wait that is still happening stops when the state does rather than when the file runs out
  // of frames, so those two loop. Every composition that depicts a result plays once.
  render(<BookingLottie kind="hourglass" size={100} />);
  expect(last().loop).toBe(true);
  expect(last().autoPlay).toBe(true);

  // The payment deadline: the clock turns for exactly as long as the window is open, and the
  // pill unmounts it the moment the server says it is not.
  render(<BookingLottie kind="clock" size={100} />);
  expect(last().loop).toBe(true);
  expect(last().autoPlay).toBe(true);

  render(<BookingLottie kind="confetti" size={100} />);
  expect(last().loop).toBe(false);

  render(<BookingLottie kind="check" size={100} />);
  expect(last().loop).toBe(false);
  // The check is driven by a ref so it can stop short of its own fade-out, so it must not autoplay.
  expect(last().autoPlay).toBe(false);
});

it('gives every kind its own composition, slowed enough to register', () => {
  const sources = (['check', 'confetti', 'hourglass'] as const).map((kind) => {
    render(<BookingLottie kind={kind} size={100} />);
    return last().source;
  });
  expect(sources.every(Boolean)).toBe(true);
  expect(new Set(sources).size).toBe(3);
  // 1x is too quick to see on a phone; this is the knob that fixed it.
  expect(last().speed).toBeLessThan(1);
});
