import { fireEvent, render, screen } from '@testing-library/react-native';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { StyleSheet } from 'react-native-css-interop';
import { cssToReactNativeRuntime } from 'react-native-css-interop/css-to-rn';
import { VerifyEmailScreen } from '@/features/auth/screens/verify-email-screen';

beforeAll(async () => {
  // Exercise the actual utility compiler, not just className strings.
  const config = require('../tailwind.config');
  const result = await postcss([tailwind(config)]).process(
    '@tailwind utilities;',
    { from: undefined },
  );
  StyleSheet.registerCompiled(cssToReactNativeRuntime(result.css));
});

afterEach(() => jest.restoreAllMocks());

it.each(['shopper', 'store-owner'] as const)(
  'keeps %s code entry invisible while rendering six readable digits',
  (actor) => {
    jest
      .spyOn(
        jest.requireActual<typeof import('react-native')>('react-native'),
        'useWindowDimensions',
      )
      .mockReturnValue({
        width: 390,
        height: 844,
        scale: 3,
        fontScale: 1,
      });
    const onVerify = jest.fn();
    render(
      <VerifyEmailScreen
        actor={actor}
        email="ana@example.com"
        resendAt={0}
        submitting={false}
        resending={false}
        onVerify={onVerify}
        onResend={jest.fn()}
        onSignOut={jest.fn()}
      />,
    );
    const input = screen.getByLabelText('6-digit verification code');
    expect(input).toHaveStyle({ position: 'absolute', opacity: 0 });
    expect(input.props.underlineColorAndroid).toBe('transparent');
    // Typing happens while focused. The cells must stay the presentation throughout; showing
    // the input on focus is what used to merge them into one box mid-entry.
    fireEvent(input, 'focus');
    fireEvent.changeText(input, '012345');
    expect(input).toHaveStyle({ position: 'absolute', opacity: 0 });
    for (const digit of '012345') {
      const cell = screen.getByText(digit, { includeHiddenElements: true });
      expect(cell).toHaveStyle({ fontSize: 20, lineHeight: 28 });
    }
    // Jest does not resolve NativeWind classes; the compact sign letters at 22/30, ExtraBold.
    expect(
      screen.getByRole('header', { name: 'Verify your email' }).props.className,
    ).toContain('text-auth-title');
    fireEvent.press(screen.getByRole('button', { name: 'Verify email' }));
    expect(onVerify).toHaveBeenCalledWith('012345');
  },
);
