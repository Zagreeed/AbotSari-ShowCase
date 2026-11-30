import { useCallback, useState } from 'react';
import { BackHandler } from 'react-native';
import {
  Redirect,
  Stack,
  useFocusEffect,
  useLocalSearchParams,
} from 'expo-router';
import { useSession } from '@/features/auth/session-provider';
import { VerifyEmailScreen } from '@/features/auth/screens/verify-email-screen';
import { useAuthForm } from '@/features/auth/use-auth-form';
export default function VerifyRoute() {
  const session = useSession();
  // Verification is the unverified session's root. Back leaves the app instead
  // of revisiting the redirect-only entry route or discarding the saved token.
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        BackHandler.exitApp();
        return true;
      });
      return () => listener.remove();
    }, []),
  );
  const { actor } = useLocalSearchParams<{ actor?: string }>();
  const verifyForm = useAuthForm(session.verify);
  const resendForm = useAuthForm(session.resend);
  const [resendSuccess, setResendSuccess] = useState(0);
  if (!session.actor || !session.user) return null;
  if (actor !== session.actor)
    return (
      <Redirect
        href={{
          pathname: '/verify-email/[actor]',
          params: { actor: session.actor },
        }}
      />
    );
  const busy = verifyForm.submitting || resendForm.submitting;
  const verify = (code: string) => {
    if (busy) return;
    resendForm.reset();
    setResendSuccess(0);
    void verifyForm.onSubmit(code);
  };
  const resend = async () => {
    if (busy) return;
    const sent = await resendForm.onSubmit(undefined);
    if (!sent) return;
    // A new code replaces the expired or used-up one, so its failure no longer describes the page.
    verifyForm.reset();
    setResendSuccess((value) => value + 1);
  };
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <VerifyEmailScreen
        actor={session.actor}
        email={session.user.email}
        resendAt={session.resendAt}
        submitting={verifyForm.submitting}
        resending={resendForm.submitting}
        status={
          verifyForm.status ??
          resendForm.status ??
          (resendSuccess
            ? {
                tone: 'success',
                message:
                  'A new code was sent. Enter the new code from your email.',
              }
            : undefined)
        }
        code={verifyForm.failure?.code}
        onVerify={verify}
        onResend={() => void resend()}
        resendSuccess={resendSuccess}
        onSignOut={() => {
          if (!busy) void session.logout();
        }}
      />
    </>
  );
}
