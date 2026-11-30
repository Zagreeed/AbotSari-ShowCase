import { fireEvent, render, screen } from '@testing-library/react-native';
import { WelcomeScreen } from '@/features/welcome/screens/welcome-screen';
import { ChooseRoleScreen } from '@/features/welcome/screens/choose-role-screen';
import { SignInScreen } from '@/features/auth/screens/sign-in-screen';
it('opens role selection from the single welcome action', () => {
  const onGetStarted = jest.fn();
  render(<WelcomeScreen onGetStarted={onGetStarted} />);
  expect(
    screen.getByRole('header', { name: 'Your neighborhood, within reach.' }),
  ).toBeOnTheScreen();
  expect(screen.getAllByRole('button')).toHaveLength(1);
  fireEvent.press(screen.getByRole('button', { name: 'Get started' }));
  expect(onGetStarted).toHaveBeenCalledTimes(1);
});
it('presents a full screen role choice without promising account role switching', () => {
  const onChoose = jest.fn();
  render(<ChooseRoleScreen onChoose={onChoose} onBack={jest.fn()} />);
  fireEvent.press(screen.getByRole('button', { name: 'Continue as shopper' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue as store owner' }),
  );
  expect(onChoose.mock.calls).toEqual([['shopper'], ['store-owner']]);
  // Each role card is the one control for its role: Back plus two cards, no nested buttons.
  expect(screen.getAllByRole('button')).toHaveLength(3);
  expect(screen.queryByText(/switch roles later/)).toBeNull();
});
it('colours the role word in the sign-in title and keeps the title whole for screen readers', () => {
  render(
    <SignInScreen
      actor="store-owner"
      onSubmit={jest.fn()}
      onBack={jest.fn()}
      onCreateAccount={jest.fn()}
      onForgotPassword={jest.fn()}
    />,
  );
  expect(
    screen.getByRole('header', { name: 'Welcome, store owner' }),
  ).toBeOnTheScreen();
  // Peach on the owner sign: 3.36:1, enough only for the large role word.
  expect(screen.getByText('store owner').props.className).toContain(
    'text-accent-peach',
  );
});
