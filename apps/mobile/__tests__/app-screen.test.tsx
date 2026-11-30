import { render, screen } from '@testing-library/react-native';
import { ScrollView, Text } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { AppScreen } from '@/components/ui/app-screen';

const keyboard = (isVisible: boolean) =>
  jest
    .mocked(useKeyboardState)
    .mockImplementation(((select: (state: { isVisible: boolean }) => unknown) =>
      select({ isVisible })) as typeof useKeyboardState);

function scroll() {
  return screen.UNSAFE_getByType(ScrollView).props as {
    enabled: boolean;
    contentContainerStyle: { paddingBottom: number };
  };
}

it('keeps no keyboard padding under the page while the keyboard is down', () => {
  keyboard(false);
  render(
    <AppScreen footer={<Text>Pay</Text>}>
      <Text>Body</Text>
    </AppScreen>,
  );
  expect(scroll().enabled).toBe(false);
});

it('makes room for the keyboard while it is up', () => {
  keyboard(true);
  render(
    <AppScreen>
      <Text>Body</Text>
    </AppScreen>,
  );
  expect(scroll().enabled).toBe(true);
});

it('counts the bottom inset once: in the footer when there is one', () => {
  keyboard(false);
  const { rerender } = render(
    <AppScreen>
      <Text>Body</Text>
    </AppScreen>,
  );
  const bare = scroll().contentContainerStyle.paddingBottom;
  rerender(
    <AppScreen footer={<Text>Pay</Text>}>
      <Text>Body</Text>
    </AppScreen>,
  );
  expect(scroll().contentContainerStyle.paddingBottom).toBeLessThanOrEqual(
    bare,
  );
});
