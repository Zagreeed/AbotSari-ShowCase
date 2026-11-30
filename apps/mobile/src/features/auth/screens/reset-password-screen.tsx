import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { useEffect } from 'react';
import { Keyboard } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { InlineNotice } from '@/components/ui/inline-notice';
import { PasswordField } from '@/components/ui/password-field';
import { PASSWORD_RULE } from '../auth-config';
import type { AuthActor, AuthStatus } from '../auth-types';
import { resetPasswordSchema } from '../validation';
import { AuthSign, signInset } from '../components/auth-sign';
import { AuthPanel } from '../components/auth-panel';

type Values = { password: string; passwordConfirmation: string };
type Props = {
  actor: AuthActor;
  /** False when the link arrived without its token or email. */
  linkComplete: boolean;
  status?: AuthStatus;
  submitting?: boolean;
  /** A server 422 on `email` means the link itself is invalid, used or expired. */
  fieldErrors?: {
    email?: string;
    password?: string;
    passwordConfirmation?: string;
  };
  onSubmit: (values: Values) => void | Promise<void>;
  onBack: () => void;
  onRequestNew: () => void;
  /** An earlier try never got an answer, so the password may already be saved. */
  uncertain?: boolean;
  onSignIn: () => void;
};
export function ResetPasswordScreen({
  actor,
  linkComplete,
  status,
  submitting = false,
  fieldErrors,
  onSubmit,
  onBack,
  onRequestNew,
  uncertain = false,
  onSignIn,
}: Props) {
  const invalid = !linkComplete || !!fieldErrors?.email;
  const {
    control,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(resetPasswordSchema),
    mode: 'onBlur',
    defaultValues: { password: '', passwordConfirmation: '' },
  });
  useEffect(() => {
    if (!fieldErrors) return;
    for (const name of ['password', 'passwordConfirmation'] as const)
      if (fieldErrors[name]) setError(name, { message: fieldErrors[name] });
    if (fieldErrors.password) setFocus('password');
  }, [fieldErrors, setError, setFocus]);
  const submit = handleSubmit(onSubmit, (bad) =>
    setFocus(bad.password ? 'password' : 'passwordConfirmation'),
  );
  const save = (
    <AppButton
      actor={actor}
      label="Save new password"
      arrow={!invalid}
      shape="panel"
      variant={invalid ? 'secondary' : 'primary'}
      disabled={invalid}
      loading={submitting}
      onPress={() => void submit()}
    />
  );
  return (
    <AppScreen
      tone={actor}
      inset={signInset(actor)}
      testID={'reset-password-' + actor}
    >
      <AuthSign
        actor={actor}
        title="Choose a new password"
        subtitle="Opened from your password reset email."
        onBack={onBack}
        disabled={submitting}
        hang="lock"
      />
      <AuthPanel actor={actor}>
        {invalid ? (
          <InlineNotice
            tone="danger"
            message={
              fieldErrors?.email ?? 'This password reset link is incomplete.'
            }
            detail={
              uncertain
                ? 'If your last try went through, your new password is already saved. Sign in with it, or request a new link.'
                : 'Request a new reset link to try again.'
            }
          />
        ) : status && !fieldErrors?.password ? (
          <InlineNotice {...status} />
        ) : null}
        <Controller
          control={control}
          name="password"
          render={({ field: { onBlur, onChange, ref, value } }) => (
            <PasswordField
              ref={ref}
              actor={actor}
              label="New password"
              placeholder="Create a strong password"
              helper={PASSWORD_RULE}
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.password?.message}
              editable={!submitting && !invalid}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => setFocus('passwordConfirmation')}
            />
          )}
        />
        <Controller
          control={control}
          name="passwordConfirmation"
          render={({ field: { onBlur, onChange, ref, value } }) => (
            <PasswordField
              ref={ref}
              actor={actor}
              label="Confirm new password"
              placeholder="Enter password again"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.passwordConfirmation?.message}
              editable={!submitting && !invalid}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
              onSubmitEditing={Keyboard.dismiss}
            />
          )}
        />
        {invalid ? (
          <>
            <AppButton
              actor={actor}
              label="Request a new link"
              arrow
              shape="panel"
              onPress={onRequestNew}
            />
            {save}
            {uncertain ? (
              <AppButton
                actor={actor}
                label="Go to sign in"
                variant="ghost"
                onPress={onSignIn}
              />
            ) : null}
          </>
        ) : (
          save
        )}
      </AuthPanel>
    </AppScreen>
  );
}
