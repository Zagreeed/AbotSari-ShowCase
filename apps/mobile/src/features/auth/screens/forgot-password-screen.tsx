import { Text } from '@/components/ui/app-text';
import { zodResolver } from '@hookform/resolvers/zod';
import { EnvelopeSimple } from 'phosphor-react-native';
import { Controller, useForm } from 'react-hook-form';
import { useEffect } from 'react';
import { View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { FormField } from '@/components/ui/form-field';
import { InlineNotice } from '@/components/ui/inline-notice';
import { theme } from '@/theme/tokens';
import type { AuthActor, AuthStatus } from '../auth-types';
import { forgotPasswordSchema } from '../validation';
import { AuthSign, signInset } from '../components/auth-sign';
import { AuthPanel } from '../components/auth-panel';

type Props = {
  actor: AuthActor;
  /** The address to start from: the last one sent, when asking for another link. */
  email?: string;
  /** Set once the server has accepted the request (always 202). */
  sent: boolean;
  status?: AuthStatus;
  submitting?: boolean;
  fieldErrors?: { email?: string };
  onSubmit: (values: { email: string }) => void | Promise<void>;
  onBack: () => void;
  onBackToSignIn: () => void;
  onSendAnother: () => void;
};

/** The request is non-enumerating, so the sent note never says whether the email has an account. */
function SentNote({ actor }: { actor: AuthActor }) {
  return (
    <View
      accessible
      className="mx-1 mt-6 gap-2 rounded-card bg-surface px-4 pb-4 pt-8"
      style={{
        boxShadow: theme.shadow.pinnedNote,
        transform: [{ rotate: '-0.6deg' }],
      }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className={`absolute -top-5 h-10 w-10 items-center justify-center self-center rounded-pill ${actor === 'store-owner' ? 'bg-action-owner' : 'bg-action-shopper'}`}
      >
        <EnvelopeSimple
          size={theme.icon.medium}
          color={theme.color.text.onAction}
        />
      </View>
      <Text className="text-ink-primary type-section-title">
        Reset link requested
      </Text>
      <Text className="text-ink-primary type-body-shopper">
        If this email belongs to an account, a reset link is on its way.
      </Text>
      <Text className="border-t border-border pt-2 text-ink-secondary type-caption">
        Can’t find it? Check your spam folder or request another link.
      </Text>
    </View>
  );
}

export function ForgotPasswordScreen({
  actor,
  email = '',
  sent,
  status,
  submitting = false,
  fieldErrors,
  onSubmit,
  onBack,
  onBackToSignIn,
  onSendAnother,
}: Props) {
  const {
    control,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<{ email: string }>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onBlur',
    defaultValues: { email },
  });
  useEffect(() => {
    if (!fieldErrors?.email) return;
    setError('email', { message: fieldErrors.email });
    setFocus('email');
  }, [fieldErrors, setError, setFocus]);
  const submit = handleSubmit(onSubmit, () => setFocus('email'));
  if (sent)
    return (
      <AppScreen
        tone={actor}
        inset={signInset(actor)}
        testID={'reset-sent-' + actor}
        footer={
          <View className="gap-2">
            <AppButton
              actor={actor}
              label="Back to sign in"
              arrow
              shape="panel"
              onPress={onBackToSignIn}
            />
            <AppButton
              actor={actor}
              label="Send another link"
              variant="secondary"
              shape="panel"
              onPress={onSendAnother}
            />
          </View>
        }
      >
        <AuthSign
          actor={actor}
          title="Check your email"
          subtitle="Follow the reset link to choose a new password."
          onBack={onBack}
        />
        <SentNote actor={actor} />
      </AppScreen>
    );
  return (
    <AppScreen
      tone={actor}
      inset={signInset(actor)}
      testID={'forgot-password-' + actor}
    >
      <AuthSign
        actor={actor}
        title="Let’s get you back in"
        subtitle="We’ll send a password reset link to your registered email."
        onBack={onBack}
        disabled={submitting}
        hang="key"
      />
      <AuthPanel actor={actor}>
        {status ? <InlineNotice {...status} /> : null}
        <Controller
          control={control}
          name="email"
          render={({ field: { onBlur, onChange, ref, value } }) => (
            <FormField
              ref={ref}
              actor={actor}
              label="Email address"
              placeholder="you@example.com"
              helper="If this email has an account, we’ll send a reset link."
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.email?.message}
              editable={!submitting}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={() => void submit()}
            />
          )}
        />
        <AppButton
          actor={actor}
          label="Send reset link"
          arrow
          shape="panel"
          loading={submitting}
          onPress={() => void submit()}
        />
      </AuthPanel>
    </AppScreen>
  );
}
