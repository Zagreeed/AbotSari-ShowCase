import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { copy } from '@/i18n/copy';
import type { AuthActor } from '../auth-types';

export function ResendCodeButton({
  actor,
  resendAt,
  submitting,
  resending,
  onResend,
  primary = false,
}: {
  actor: AuthActor;
  resendAt: number;
  submitting: boolean;
  resending: boolean;
  onResend: () => void;
  /** The page's main action once the code has expired or the attempts are used up. */
  primary?: boolean;
}) {
  const [seconds, setSeconds] = useState(() =>
    Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)),
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      const remaining = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining > 0 && AppState.currentState === 'active')
        timer = setTimeout(refresh, 1000);
    };
    refresh();
    const listener = AppState.addEventListener('change', refresh);
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [resendAt]);
  const time =
    Math.floor(seconds / 60)
      .toString()
      .padStart(2, '0') +
    ':' +
    (seconds % 60).toString().padStart(2, '0');
  return (
    <AppButton
      actor={actor}
      label={
        seconds > 0 ? copy('Resend code in {{time}}', { time }) : 'Resend code'
      }
      variant={primary ? 'primary' : 'ghost'}
      size={primary ? 'default' : 'compact'}
      shape={primary ? 'panel' : 'pill'}
      arrow={primary && seconds === 0}
      loading={resending}
      disabled={seconds > 0 || submitting}
      onPress={onResend}
    />
  );
}
