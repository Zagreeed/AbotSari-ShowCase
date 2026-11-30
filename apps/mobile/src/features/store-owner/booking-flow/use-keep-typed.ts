import { useNavigation } from 'expo-router';
import { useEffect, useRef } from 'react';
import { decide } from '@/stores/decision-store';

/**
 * A typed reason is not thrown away by Back, the gesture or the hardware button without asking.
 * `release()` lets a screen leave on its own once the reason has been sent.
 */
export function useKeepTyped(text: string, record: string) {
  const navigation = useNavigation();
  const released = useRef(false);
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (event) => {
        if (released.current || text.trim().length === 0) return;
        event.preventDefault();
        decide({
          title: 'Discard your reason?',
          message:
            'What you typed is not sent. Nothing changes on this booking.',
          record,
          confirmLabel: 'Discard reason',
          cancelLabel: 'Keep writing',
          onConfirm: () => navigation.dispatch(event.data.action),
        });
      }),
    [navigation, text, record],
  );
  return {
    release: () => {
      released.current = true;
    },
  };
}
