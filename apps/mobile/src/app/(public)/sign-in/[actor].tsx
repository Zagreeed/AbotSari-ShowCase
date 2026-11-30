import { AuthNavigationLock } from '@/features/auth/components/auth-navigation-lock';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { SignInScreen } from '@/features/auth/screens/sign-in-screen';
import { isAuthActor } from '@/features/auth/auth-config';
import type { SignInValues } from '@/features/auth/auth-types';
import { useSession } from '@/features/auth/session-provider';
import { useAuthForm } from '@/features/auth/use-auth-form';
export default function SignInRoute() {
  const { actor, reset } = useLocalSearchParams<{
    actor?: string;
    reset?: string;
  }>();
  const router = useRouter();
  const session = useSession();
  const form = useAuthForm((values: SignInValues) =>
    // Unreachable with a bad actor: the redirect below renders instead of the form.
    isAuthActor(actor) ? session.signIn(actor, values) : Promise.resolve(),
  );
  if (!isAuthActor(actor)) return <Redirect href="/choose-role" />;
  return (
    <>
      <AuthNavigationLock pending={form.submitting} />
      <SignInScreen
        actor={actor}
        {...form}
        invalidCredentials={form.failure?.status === 401}
        status={
          form.status ??
          (session.notice
            ? { tone: 'warning', message: session.notice }
            : undefined)
        }
        notice={
          reset === '1'
            ? 'Your new password is saved. Sign in with it now.'
            : undefined
        }
        onBack={() => router.dismissTo('/choose-role')}
        onForgotPassword={() =>
          router.push({ pathname: '/forgot-password', params: { actor } })
        }
        onCreateAccount={() =>
          router.push({ pathname: '/sign-up/[actor]', params: { actor } })
        }
      />
    </>
  );
}
