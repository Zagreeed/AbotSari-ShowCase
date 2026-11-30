import { render, screen, waitFor } from '@testing-library/react-native';
import { Dimensions, View } from 'react-native';
import {
  CelebrationBackdrop,
  Confetti,
  SuccessMark,
} from '@/features/booking/booking-celebration';
import { theme } from '@/theme/tokens';

// The motion-enabled counterpart to booking-submitted.test.tsx, which runs on jest.setup.ts's
// global useReducedMotion: () => true. Overriding that needs its own module registry, so it needs
// its own file rather than jest.resetModules.
//
// Mock factories stay plain data here: requiring react-native inside one trips nativewind's babel
// transform, which jest.mock does not allow.
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => false }));

let mockNativeMissing = false;
const mockFinishers: (() => void)[] = [];

// React.lazy must resolve to a component function, not a host-component string.
function mockLottie({
  testID,
  onFinish,
}: {
  testID?: string;
  onFinish?: () => void;
}) {
  if (onFinish && !mockFinishers.includes(onFinish))
    mockFinishers.push(onFinish);
  return <View testID={testID} />;
}

// Stands in for the native Lottie view. The throwing getter reproduces an older development APK
// where lottie-react-native is absent, which is what the lazy boundary exists to survive.
jest.mock('@/features/booking/booking-lottie', () => ({
  __esModule: true,
  get default() {
    if (mockNativeMissing) throw new Error('lottie-react-native is not linked');
    return mockLottie;
  },
}));

beforeEach(() => {
  mockNativeMissing = false;
  mockFinishers.length = 0;
});

afterEach(() => jest.restoreAllMocks());

const silenceBoundary = () =>
  jest.spyOn(console, 'error').mockImplementation(() => undefined);

// Both animations are decorative and hidden from assistive technology, so every query here has to
// opt into hidden elements. A default query finding them would itself be the bug.
const hidden = { includeHiddenElements: true } as const;

/** Nearest real host view, skipping the composite wrappers NativeWind inserts. */
function hostParent(node: ReturnType<typeof screen.getByTestId>) {
  let parent = node.parent;
  while (parent && typeof parent.type !== 'string') parent = parent.parent;
  return parent!;
}

describe('SuccessMark', () => {
  it('never previews a finished check before the animation draws one', async () => {
    render(<SuccessMark />);
    // The hero holds its box but stays empty until Lottie mounts. A finished mark here would be
    // seen and then replaced by one drawing itself from nothing, which reads as a flicker.
    expect(screen.queryByTestId('booking-static-done', hidden)).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByTestId('booking-check-animation', hidden),
      ).toBeTruthy(),
    );
    expect(screen.queryByTestId('booking-static-done', hidden)).toBeNull();
  });

  it('plays the hourglass instead of the check while a booking is still waiting', async () => {
    render(<SuccessMark kind="waiting" />);
    await waitFor(() =>
      expect(
        screen.getByTestId('booking-hourglass-animation', hidden),
      ).toBeTruthy(),
    );
    // A finished check beside a booking nobody has decided on would claim the decision.
    expect(screen.queryByTestId('booking-check-animation', hidden)).toBeNull();
    expect(screen.queryByTestId('booking-static-done', hidden)).toBeNull();
  });

  it('falls back to the matching static mark, not the other one', async () => {
    mockNativeMissing = true;
    const logged = silenceBoundary();
    render(<SuccessMark kind="waiting" />);
    await waitFor(() =>
      expect(screen.getByTestId('booking-static-waiting', hidden)).toBeTruthy(),
    );
    expect(screen.queryByTestId('booking-static-done', hidden)).toBeNull();
    logged.mockRestore();
  });

  it('keeps the screen complete when the native module is missing', async () => {
    mockNativeMissing = true;
    const logged = silenceBoundary();
    render(<SuccessMark />);
    // The fallback is the static mark, so the hero never collapses to an empty box.
    await waitFor(() =>
      expect(screen.getByTestId('booking-static-done', hidden)).toBeTruthy(),
    );
    expect(screen.queryByTestId('booking-check-animation', hidden)).toBeNull();
    logged.mockRestore();
  });

  it('stays out of the accessibility tree', async () => {
    render(<SuccessMark />);
    await waitFor(() =>
      expect(
        screen.getByTestId('booking-check-animation', hidden),
      ).toBeTruthy(),
    );
    // Same node, default query: assistive technology must not reach the animation.
    expect(screen.queryByTestId('booking-check-animation')).toBeNull();
    expect(screen.queryByRole('image')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Confetti', () => {
  it('plays once and unmounts itself when the composition finishes', async () => {
    render(<Confetti />);
    await waitFor(() =>
      expect(
        screen.getByTestId('booking-confetti-animation', hidden),
      ).toBeTruthy(),
    );
    const [finish] = mockFinishers;
    expect(finish).toBeDefined();
    finish?.();
    await waitFor(() =>
      expect(
        screen.queryByTestId('booking-confetti-animation', hidden),
      ).toBeNull(),
    );
  });

  it('centres itself on the hero rather than hanging below it', async () => {
    render(<Confetti />);
    await waitFor(() =>
      expect(
        screen.getByTestId('booking-confetti-animation', hidden),
      ).toBeTruthy(),
    );
    // The composition is square and screen-wide, so it only lines up with the check when it is
    // pulled up by half the difference. `top: 0` put its centre half a screen too low.
    const { width } = Dimensions.get('window');
    expect(
      hostParent(screen.getByTestId('booking-confetti-animation', hidden)),
    ).toHaveStyle({ top: (theme.layout.successMarkSize - width) / 2 });
  });

  it('renders nothing rather than surfacing a decorative failure', async () => {
    mockNativeMissing = true;
    const logged = silenceBoundary();
    render(<Confetti />);
    // Give the deferred mount the same window the passing case needs before asserting absence.
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(
      screen.queryByTestId('booking-confetti-animation', hidden),
    ).toBeNull();
    logged.mockRestore();
  });
});

describe('CelebrationBackdrop', () => {
  it('renders decoration with no text or focusable node', () => {
    render(<CelebrationBackdrop />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.toJSON()).toBeTruthy();
  });
});
