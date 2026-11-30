import { AuthNavigationLock } from '@/features/auth/components/auth-navigation-lock';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { authApi } from '@/features/auth/auth-api';
import { isAuthActor } from '@/features/auth/auth-config';
import { ForgotPasswordScreen } from '@/features/auth/screens/forgot-password-screen';
import { useSession } from '@/features/auth/session-provider';
import { useAuthForm } from '@/features/auth/use-auth-form';
export default function ForgotPasswordRoute() {
  const params = useLocalSearchParams<{ actor?: string; email?: string }>();
  const router = useRouter();
  const session = useSession();
  const actor = isAuthActor(params.actor)
    ? params.actor
    : (session.actor ?? 'shopper');
  const [sentTo, setSentTo] = useState<string>();
  const [email, setEmail] = useState(params.email ?? '');
  // `sent` is the server's 202, never assumed: a refused or unreached request stays on the form.
  const form = useAuthForm(async ({ email: address }: { email: string }) => {
    await authApi.forgotPassword(address);
    setEmail(address);
    setSentTo(address);
  });
  const signIn = () =>
    router.replace({ pathname: '/sign-in/[actor]', params: { actor } });
  return (
    <>
      <AuthNavigationLock pending={form.submitting} />
      <ForgotPasswordScreen
        key={sentTo ? 'sent' : 'form'}
        actor={actor}
        email={email}
        sent={!!sentTo}
        status={form.status}
        submitting={form.submitting}
        fieldErrors={form.fieldErrors}
        onSubmit={form.onSubmit}
        onBack={() => (router.canGoBack() ? router.back() : signIn())}
        onBackToSignIn={signIn}
        onSendAnother={() => {
          form.reset();
          setSentTo(undefined);
        }}
      />
    </>
  );
}
