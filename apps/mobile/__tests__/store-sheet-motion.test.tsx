import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Reanimated from 'react-native-reanimated';
import { StoreSheet } from '@/features/discovery/store-sheet';
import { fixtureStores } from '../test-fixtures/stores';

it('keeps the selected sheet mounted until its exit completes and ignores repeated dismiss actions', () => {
  jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(false);
  let finish: ((finished?: boolean) => void) | undefined;
  jest
    .spyOn(Reanimated, 'withTiming')
    .mockImplementation((value, _config, callback) => {
      finish = callback;
      return value;
    });
  const dismiss = jest.fn();
  render(
    <GestureHandlerRootView>
      <StoreSheet
        store={{ ...fixtureStores[0]!, distanceKm: 0.3 }}
        expanded={false}
        previewHeight={380}
        expandedHeight={700}
        bottomInset={0}
        fromLocation={false}
        onRetryDetails={jest.fn()}
        onExpand={jest.fn()}
        onBack={jest.fn()}
        onDismiss={dismiss}
        onMap={jest.fn()}
      />
    </GestureHandlerRootView>,
  );
  fireEvent(
    screen.getByRole('button', { name: 'Expand store preview' }),
    'accessibilityAction',
    { nativeEvent: { actionName: 'escape' } },
  );
  const exit = finish;
  fireEvent(
    screen.getByRole('button', { name: 'Expand store preview' }),
    'accessibilityAction',
    { nativeEvent: { actionName: 'escape' } },
  );
  expect(finish).toBe(exit);
  expect(dismiss).not.toHaveBeenCalled();
  act(() => exit?.(false));
  expect(dismiss).not.toHaveBeenCalled();
  act(() => exit?.(true));
  expect(dismiss).toHaveBeenCalledTimes(1);
  jest.restoreAllMocks();
});
