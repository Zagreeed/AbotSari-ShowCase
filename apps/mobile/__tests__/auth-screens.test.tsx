import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { SignInScreen } from '@/features/auth/screens/sign-in-screen';
import { SignUpScreen } from '@/features/auth/screens/sign-up-screen';

const navigation = {
  onBack: jest.fn(),
  onForgotPassword: jest.fn(),
  onCreateAccount: jest.fn(),
};

it('renders role-aware sign-in copy, toggles password visibility, and retains invalid input', async () => {
  render(<SignInScreen actor="shopper" onSubmit={jest.fn()} {...navigation} />);
  expect(
    screen.getByRole('header', { name: 'Welcome back, shopper' }),
  ).toBeOnTheScreen();

  fireEvent.changeText(screen.getByLabelText('Email address'), 'not-an-email');
  fireEvent.changeText(screen.getByLabelText('Password'), 'kept password');
  fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
  expect(screen.getByRole('button', { name: 'Hide password' })).toHaveProp(
    'accessibilityState',
    { expanded: true },
  );
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Sign in' })),
  );

  expect(screen.getByDisplayValue('not-an-email')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('kept password')).toBeOnTheScreen();
  expect(screen.getByText('Enter a valid email address.')).toBeOnTheScreen();
});

it('shows a refused sign-in above the button, clear of the hanging tag', () => {
  const message =
    'The email or password is incorrect, or your session has expired.';
  render(
    <SignInScreen
      actor="shopper"
      onSubmit={jest.fn()}
      status={{ tone: 'danger', message }}
      invalidCredentials
      {...navigation}
    />,
  );
  expect(screen.getByRole('alert')).toHaveTextContent(message);
  // Reading order: fields, "Forgot password?", the notice, then the button.
  const tree = JSON.stringify(screen.toJSON());
  expect(tree.indexOf('Forgot password?')).toBeLessThan(tree.indexOf(message));
  expect(tree.indexOf(message)).toBeLessThan(
    tree.indexOf('"accessibilityLabel":"Sign in'),
  );
});

it('submits normalized registration form values to its handler', async () => {
  const onSubmit = jest.fn();
  const fetchSpy = jest.spyOn(globalThis, 'fetch');
  render(
    <SignUpScreen
      actor="store-owner"
      onBack={jest.fn()}
      onSignIn={jest.fn()}
      onSubmit={onSubmit}
    />,
  );

  fireEvent.changeText(screen.getByLabelText('First name'), ' Ana ');
  fireEvent.changeText(screen.getByLabelText('Last name'), ' Santos ');
  fireEvent.changeText(
    screen.getByLabelText('Email address'),
    ' ANA@example.com ',
  );
  fireEvent.changeText(
    screen.getByLabelText('Philippine mobile number, country code +63'),
    '0917 123 4567',
  );
  fireEvent.changeText(screen.getByLabelText('Password'), 'Neighbor1');
  fireEvent.changeText(screen.getByLabelText('Confirm password'), 'Neighbor1');
  fireEvent.press(
    screen.getByRole('checkbox', {
      name: 'I agree to the Store Partner Terms and Privacy Policy. Email verification is required.',
    }),
  );
  await act(async () =>
    fireEvent.press(
      screen.getByRole('button', { name: 'Create owner account' }),
    ),
  );

  expect(onSubmit.mock.calls[0]?.[0]).toEqual(
    expect.objectContaining({
      firstName: 'Ana',
      lastName: 'Santos',
      email: 'ana@example.com',
      mobileNumber: '+639171234567',
      acceptedTerms: true,
    }),
  );
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
});

it('exposes pending and disabled button semantics', () => {
  render(
    <SignInScreen
      actor="store-owner"
      submitting
      onSubmit={jest.fn()}
      {...navigation}
    />,
  );
  expect(
    screen.getByRole('button', {
      name: 'Sign in, in progress',
    }),
  ).toHaveProp('accessibilityState', { busy: true, disabled: true });
  expect(
    screen.getByText(
      'Email verification confirms your email, not store approval.',
    ),
  ).toBeOnTheScreen();
});
