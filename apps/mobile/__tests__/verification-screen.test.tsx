import { fireEvent, render, screen } from '@testing-library/react-native';
import { VerifyEmailScreen } from '@/features/auth/screens/verify-email-screen';
const props = {
  actor: 'shopper' as const,
  email: 'ana@example.com',
  resendAt: 0,
  submitting: false,
  resending: false,
  onVerify: jest.fn(),
  onResend: jest.fn(),
  onSignOut: jest.fn(),
};
beforeEach(() => jest.clearAllMocks());
it('starts empty and accepts a pasted code including a leading zero', () => {
  render(<VerifyEmailScreen {...props} />);
  expect(screen.getByRole('button', { name: 'Verify email' })).toBeDisabled();
  fireEvent.changeText(
    screen.getByLabelText('6-digit verification code'),
    '01 2345',
  );
  fireEvent.press(screen.getByRole('button', { name: 'Verify email' }));
  expect(props.onVerify).toHaveBeenCalledWith('012345');
});
it('blocks verification and resend during an in-flight request', () => {
  render(<VerifyEmailScreen {...props} submitting />);
  expect(
    screen.getByRole('button', { name: 'Verify email, in progress' }),
  ).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Resend code' })).toBeDisabled();
});
it('renders server failure without discarding the code or email', () => {
  const view = render(<VerifyEmailScreen {...props} />);
  fireEvent.changeText(
    screen.getByLabelText('6-digit verification code'),
    '123456',
  );
  view.rerender(
    <VerifyEmailScreen
      {...props}
      status={{
        tone: 'danger',
        message: 'That code has expired. Request a new code.',
      }}
    />,
  );
  expect(screen.getByDisplayValue('123456')).toBeOnTheScreen();
  expect(screen.getByText(props.email)).toBeOnTheScreen();
  expect(screen.getByRole('alert')).toBeOnTheScreen();
});
