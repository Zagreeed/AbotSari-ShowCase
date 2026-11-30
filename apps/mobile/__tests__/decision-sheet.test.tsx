import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Modal } from 'react-native';
import { Trash } from 'phosphor-react-native';
import { DecisionSheet } from '@/components/ui/decision-sheet';
import { decide, useDecisionStore } from '@/stores/decision-store';

beforeEach(() => useDecisionStore.setState({ decision: null }));

const ask = (onConfirm = jest.fn()) => {
  act(() =>
    decide({
      title: 'Remove this parcel?',
      message: 'Its entered details will be lost and the quote will refresh.',
      record: 'Parcel 2 of 3',
      icon: Trash,
      confirmLabel: 'Remove parcel',
      cancelLabel: 'Keep parcel',
      onConfirm,
    }),
  );
  return onConfirm;
};

it('states the decision, the record it acts on and both explicit choices', () => {
  render(<DecisionSheet />);
  expect(screen.queryByTestId('decision-sheet')).toBeNull();
  ask();
  expect(
    screen.getByRole('header', { name: 'Remove this parcel?' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Parcel 2 of 3')).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Its entered details will be lost and the quote will refresh.',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Remove parcel' }),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Keep parcel' })).toBeOnTheScreen();
});

it('confirms once and closes before running the choice', () => {
  render(<DecisionSheet />);
  const onConfirm = ask(
    jest.fn(() => expect(useDecisionStore.getState().decision).toBeNull()),
  );
  fireEvent.press(screen.getByRole('button', { name: 'Remove parcel' }));
  expect(onConfirm).toHaveBeenCalledTimes(1);
  expect(useDecisionStore.getState().decision).toBeNull();
});

it('treats keeping, the scrim and Android Back all as the keep choice', () => {
  render(<DecisionSheet />);
  const onConfirm = ask();
  fireEvent.press(screen.getByRole('button', { name: 'Keep parcel' }));
  expect(useDecisionStore.getState().decision).toBeNull();

  ask(onConfirm);
  // The panel is the modal view, so the scrim beside it is outside what a screen reader reaches.
  fireEvent.press(
    screen.getByTestId('sheet-scrim', { includeHiddenElements: true }),
  );
  expect(useDecisionStore.getState().decision).toBeNull();

  ask(onConfirm);
  act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
  expect(useDecisionStore.getState().decision).toBeNull();
  expect(onConfirm).not.toHaveBeenCalled();
});
