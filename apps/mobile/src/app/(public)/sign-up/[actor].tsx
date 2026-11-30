import { AuthNavigationLock } from '@/features/auth/components/auth-navigation-lock';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { isAuthActor } from '@/features/auth/auth-config';
import { SignUpScreen } from '@/features/auth/screens/sign-up-screen';
import { useSession } from '@/features/auth/session-provider';
import { useAuthForm } from '@/features/auth/use-auth-form';
import type { SignUpValues } from '@/features/auth/auth-types';
export default function SignUpRoute() {
  const { actor } = useLocalSearchParams<{ actor?: string }>();
  const router = useRouter();
  const session = useSession();
  const form = useAuthForm((values: SignUpValues) =>
    session.register(isAuthActor(actor) ? actor : 'shopper', values),
  );
  if (!isAuthActor(actor)) return <Redirect href="/choose-role" />;
  const signIn = () =>
    router.dismissTo({ pathname: '/sign-in/[actor]', params: { actor } });
  return (
    <>
      <AuthNavigationLock pending={form.submitting} />
      <SignUpScreen
        actor={actor}
        {...form}
        status={
          form.status && form.uncertain && form.fieldErrors?.email
            ? {
                ...form.status,
                detail:
                  'If your last try went through, this account already exists. Sign in with this email.',
              }
            : form.status
        }
        onBack={signIn}
        onSignIn={signIn}
      />
    </>
  );
}
