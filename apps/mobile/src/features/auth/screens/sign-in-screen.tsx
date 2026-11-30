import { Text } from '@/components/ui/app-text';
import { zodResolver } from '@hookform/resolvers/zod';
import { User } from 'phosphor-react-native';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, View } from 'react-native';
import { useEffect } from 'react';
import Animated, { FadeIn } from 'react-native-reanimated';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { FormField } from '@/components/ui/form-field';
import { PasswordField } from '@/components/ui/password-field';
import { InlineNotice } from '@/components/ui/inline-notice';
import { theme } from '@/theme/tokens';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { authActorConfig } from '../auth-config';
import type { AuthActor, AuthStatus, SignInValues } from '../auth-types';
import { signInSchema } from '../validation';
import { AuthSign, signInset } from '../components/auth-sign';
import { AuthPanel, TrustNote } from '../components/auth-panel';
export type SignInScreenProps = {
  actor: AuthActor;
  status?: AuthStatus;
  submitting?: boolean;
  fieldErrors?: Partial<Record<keyof SignInValues, string>>;
  /** A refused email and password pair: both fields take the danger border. */
  invalidCredentials?: boolean;
  onSubmit: (values: SignInValues) => void | Promise<void>;
  onBack: () => void;
  onCreateAccount: () => void;
  onForgotPassword: () => void;
  /** A confirmation from the previous page (a saved password), shown until the next submit. */
  notice?: string;
};
export function SignInScreen({
  actor,
  status,
  submitting = false,
  fieldErrors,
  invalidCredentials = false,
  onSubmit,
  onBack,
  onCreateAccount,
  onForgotPassword,
  notice,
}: SignInScreenProps) {
  const config = authActorConfig[actor];
  const reduced = useReduceMotion();
  const {
    control,
    handleSubmit,
    setFocus,
    setError,
    formState: { errors },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    mode: 'onBlur',
    defaultValues: { email: '', password: '' },
  });
  useEffect(() => {
    if (!fieldErrors) return;
    for (const name of ['email', 'password'] as const)
      if (fieldErrors[name]) setError(name, { message: fieldErrors[name] });
    const first = (['email', 'password'] as const).find((k) => fieldErrors[k]);
    if (first) setFocus(first);
  }, [fieldErrors, setError, setFocus]);
  const submit = handleSubmit(onSubmit, (invalid) => {
    const first = (['email', 'password'] as const).find((k) => invalid[k]);
    if (first) setFocus(first);
  });
  return (
    <AppScreen
      tone={actor}
      inset={signInset(actor)}
      testID={'sign-in-' + actor}
    >
      <AuthSign
        actor={actor}
        title={config.signInTitle}
        subtitle={config.signInDescription}
        onBack={onBack}
        disabled={submitting}
        hang="open"
        nudge={status?.message}
      />
      <AuthPanel actor={actor}>
        <Controller
          control={control}
          name="email"
          render={({ field: { onBlur, onChange, ref, value } }) => (
            <FormField
              ref={ref}
              actor={actor}
              label="Email address"
              placeholder="Enter your email address"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.email?.message}
              invalid={invalidCredentials}
              editable={!submitting}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => setFocus('password')}
              leftAccessory={
                <User
                  size={theme.icon.medium}
                  color={theme.color.text.secondary}
                />
              }
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field: { onBlur, onChange, ref, value } }) => (
            <PasswordField
              ref={ref}
              actor={actor}
              label="Password"
              placeholder="Enter your password"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.password?.message}
              invalid={invalidCredentials}
              editable={!submitting}
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={() => void submit()}
            />
          )}
        />
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Forgot password?"
          accessibilityState={{ disabled: submitting }}
          disabled={submitting}
          onPress={onForgotPassword}
          className="-my-2 min-h-target justify-center self-end"
        >
          <Text
            className={`underline type-label ${actor === 'store-owner' ? 'text-ink-owner' : 'text-action-shopper'}`}
          >
            Forgot password?
          </Text>
        </Pressable>
        {/* Above the button, not the form's top: the hanging "Bukas" tag covers the top right. */}
        {status || notice ? (
          <Animated.View
            key={status?.message ?? notice}
            entering={reduced ? undefined : FadeIn.duration(theme.motion.state)}
          >
            {status ? (
              <InlineNotice {...status} />
            ) : (
              <InlineNotice tone="success" message={notice!} />
            )}
          </Animated.View>
        ) : null}
        <AppButton
          actor={actor}
          label={config.signInCta}
          arrow
          shape="panel"
          onPress={() => void submit()}
          loading={submitting}
        />
        <View className="flex-row items-center gap-3 py-2">
          <View className="flex-1 border-t border-border" />
          <Text className="text-ink-secondary type-caption">
            {config.divider}
          </Text>
          <View className="flex-1 border-t border-border" />
        </View>
        <AppButton
          actor={actor}
          label={config.registrationLink}
          onPress={onCreateAccount}
          disabled={submitting}
          variant="secondary"
          shape="panel"
        />
        <TrustNote actor={actor}>{config.trustNote}</TrustNote>
      </AuthPanel>
    </AppScreen>
  );
}
