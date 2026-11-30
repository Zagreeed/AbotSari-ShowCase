import { AuthNavigationLock } from '@/features/auth/components/auth-navigation-lock';
import { router, useLocalSearchParams } from 'expo-router';
import { authApi } from '@/features/auth/auth-api';
import { isAuthActor } from '@/features/auth/auth-config';
import { ResetPasswordScreen } from '@/features/auth/screens/reset-password-screen';
import { useSession } from '@/features/auth/session-provider';
import { useAuthForm } from '@/features/auth/use-auth-form';
/**
 * Opened by `abotsari://reset-password?token&email&actor`, which the backend's bridge page
 * (`GET /reset-password`) hands over from the reset email. It sits outside the session groups so
 * the link opens on a phone that is still signed in.
 */
export default function ResetPasswordRoute() {
  const params = useLocalSearchParams<{
    token?: string;
    email?: string;
    actor?: string;
  }>();
  const session = useSession();
  const actor = isAuthActor(params.actor)
    ? params.actor
    : (session.actor ?? 'shopper');
  const token = typeof params.token === 'string' ? params.token : '';
  const email = typeof params.email === 'string' ? params.email : '';
  // A reset revokes every token on the server, so a session still held here is already dead.
  const toSignIn = async (reset: boolean) => {
    if (session.phase === 'signed-in') await session.logout();
    router.replace({
      pathname: '/sign-in/[actor]',
      params: reset ? { actor, reset: '1' } : { actor },
    });
  };
  // Forgot password is signed-out only (root layout); the reset it leads to ends this session anyway.
  const toForgot = async () => {
    if (session.phase === 'signed-in') await session.logout();
    router.replace({ pathname: '/forgot-password', params: { actor, email } });
  };
  const form = useAuthForm(
    async (values: { password: string; passwordConfirmation: string }) => {
      await authApi.resetPassword({ email, token, ...values });
      await toSignIn(true);
    },
  );
  return (
    <>
      <AuthNavigationLock pending={form.submitting} />
      <ResetPasswordScreen
        actor={actor}
        linkComplete={!!token && !!email}
        status={
          form.status && form.failure?.status === 0
            ? {
                ...form.status,
                detail:
                  'We don’t know yet if your new password was saved. Try again, or sign in with it.',
              }
            : form.status
        }
        submitting={form.submitting}
        fieldErrors={form.fieldErrors}
        onSubmit={form.onSubmit}
        uncertain={form.uncertain}
        onSignIn={() => void toSignIn(false)}
        onBack={() =>
          router.canGoBack() ? router.back() : router.replace('/')
        }
        onRequestNew={() => void toForgot()}
      />
    </>
  );
}
