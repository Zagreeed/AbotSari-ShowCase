import { Text } from '@/components/ui/app-text';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { useCallback, useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Keyboard,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import { EnvelopeSimple, User } from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { FormField } from '@/components/ui/form-field';
import { InlineNotice } from '@/components/ui/inline-notice';
import { PasswordField } from '@/components/ui/password-field';
import { theme } from '@/theme/tokens';
import { authActorConfig, PASSWORD_RULE } from '../auth-config';
import type { AuthActor, AuthStatus, SignUpValues } from '../auth-types';
import { signUpSchema } from '../validation';
import { AuthSign, signInset } from '../components/auth-sign';
import { AuthPanel, TrustNote } from '../components/auth-panel';
export type SignUpScreenProps = {
  actor: AuthActor;
  status?: AuthStatus;
  submitting?: boolean;
  fieldErrors?: Partial<Record<keyof SignUpValues, string>>;
  onSubmit: (values: SignUpValues) => void | Promise<void>;
  onSignIn: () => void;
  onBack: () => void;
};
const order = [
  'firstName',
  'lastName',
  'mobileNumber',
  'email',
  'password',
  'passwordConfirmation',
  'acceptedTerms',
] as const;
export function SignUpScreen({
  actor,
  status,
  submitting = false,
  fieldErrors,
  onSubmit,
  onSignIn,
  onBack,
}: SignUpScreenProps) {
  const scrollRef = useRef<ScrollView>(null);
  const consentRef = useRef<View>(null);
  const panelY = useRef(0);
  const consentY = useRef(0);
  const focusFrame = useRef<number | null>(null);
  const focusConsent = useCallback(() => {
    Keyboard.dismiss();
    if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    focusFrame.current = requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: panelY.current + consentY.current,
        animated: false,
      });
      const node = findNodeHandle(consentRef.current);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    });
  }, []);
  useEffect(
    () => () => {
      if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    },
    [],
  );
  const config = authActorConfig[actor];
  const owner = actor === 'store-owner';
  const { width, fontScale } = useWindowDimensions();
  const {
    control,
    handleSubmit,
    setFocus,
    setError,
    formState: { errors },
  } = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    mode: 'onBlur',
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      mobileNumber: '',
      password: '',
      passwordConfirmation: '',
      acceptedTerms: false,
    },
  });
  useEffect(() => {
    if (!fieldErrors) return;
    for (const name of order)
      if (fieldErrors[name]) setError(name, { message: fieldErrors[name] });
    const first = order.find((k) => fieldErrors[k]);
    if (first === 'acceptedTerms') focusConsent();
    else if (first) setFocus(first);
  }, [fieldErrors, setError, setFocus, focusConsent]);
  const submit = () =>
    handleSubmit(onSubmit, (invalid) => {
      const first = order.find((k) => invalid[k]);
      if (first === 'acceptedTerms') focusConsent();
      else if (first) setFocus(first);
    })();
  const nameField = (name: 'firstName' | 'lastName') => (
    <Controller
      control={control}
      name={name}
      render={({ field: { onBlur, onChange, ref, value } }) => (
        <FormField
          ref={ref}
          actor={actor}
          label={name === 'firstName' ? 'First name' : 'Last name'}
          placeholder={
            name === 'firstName'
              ? owner
                ? 'Maria'
                : 'Juan'
              : owner
                ? 'Santos'
                : 'Dela Cruz'
          }
          value={value}
          onBlur={onBlur}
          onChangeText={onChange}
          error={errors[name]?.message}
          editable={!submitting}
          autoComplete={name === 'firstName' ? 'given-name' : 'family-name'}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() =>
            setFocus(name === 'firstName' ? 'lastName' : 'mobileNumber')
          }
          leftAccessory={
            name === 'firstName' ? (
              <User
                size={theme.icon.medium}
                color={theme.color.text.secondary}
              />
            ) : undefined
          }
        />
      )}
    />
  );
  return (
    <AppScreen
      scrollRef={scrollRef}
      tone={actor}
      inset={signInset(actor)}
      testID={'sign-up-' + actor}
    >
      <AuthSign
        actor={actor}
        title={config.signUpTitle}
        subtitle={config.signUpDescription}
        onBack={onBack}
        disabled={submitting}
        compact
        hang="sachets"
      />
      <AuthPanel
        actor={actor}
        onLayout={(event) => {
          panelY.current = event.nativeEvent.layout.y;
        }}
      >
        {status ? <InlineNotice {...status} /> : null}
        <Text
          accessibilityRole="header"
          className="pt-1 font-jakarta-bold text-body-shopper text-ink-primary"
        >
          About you
        </Text>
        <View
          className={
            width / fontScale >= 360 && fontScale < theme.layout.largeFontScale
              ? 'flex-row gap-3'
              : 'gap-4'
          }
        >
          <View className="flex-1">{nameField('firstName')}</View>
          <View className="flex-1">{nameField('lastName')}</View>
        </View>
        <Controller
          control={control}
          name="mobileNumber"
          render={({ field: { onBlur, onChange, ref, value } }) => (
            <FormField
              ref={ref}
              actor={actor}
              label="Mobile number"
              accessibilityLabel="Philippine mobile number, country code +63"
              helper="Enter 917 123 4567 after +63."
              placeholder="917 123 4567"
              value={value}
              onBlur={onBlur}
              onChangeText={(text) =>
                onChange(text.replace(/^\+63[\s-]?/, '').replace(/^0(?=9)/, ''))
              }
              error={errors.mobileNumber?.message}
              editable={!submitting}
              autoComplete="tel"
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => setFocus('email')}
              leftAccessory={
                <Text
                  className={[
                    'border-r border-border pr-2 font-jakarta-semibold text-caption',
                    owner ? 'text-ink-owner' : 'text-action-shopper',
                  ].join(' ')}
                >
                  +63
                </Text>
              }
            />
          )}
        />
        <Text
          accessibilityRole="header"
          className="pt-1 font-jakarta-bold text-body-shopper text-ink-primary"
        >
          Sign-in details
        </Text>
        <Controller
          control={control}
          name="email"
          render={({ field: { onBlur, onChange, ref, value } }) => (
            <FormField
              ref={ref}
              actor={actor}
              label="Email address"
              placeholder={owner ? 'maria@email.com' : 'juan@email.com'}
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.email?.message}
              editable={!submitting}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => setFocus('password')}
              leftAccessory={
                <EnvelopeSimple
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
              placeholder="Create a strong password"
              helper={PASSWORD_RULE}
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.password?.message}
              editable={!submitting}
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
              label="Confirm password"
              placeholder="Enter password again"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.passwordConfirmation?.message}
              editable={!submitting}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
              onSubmitEditing={Keyboard.dismiss}
            />
          )}
        />
        <View
          onLayout={(event) => {
            consentY.current = event.nativeEvent.layout.y;
          }}
        >
          <Controller
            control={control}
            name="acceptedTerms"
            render={({ field: { onChange, value } }) => (
              <CheckboxField
                controlRef={consentRef}
                disabled={submitting}
                actor={actor}
                checked={value}
                onChange={onChange}
                error={errors.acceptedTerms?.message}
                label={config.terms}
              />
            )}
          />
        </View>
        <AppButton
          actor={actor}
          label={config.signUpCta}
          arrow
          shape="panel"
          loading={submitting}
          onPress={() => void submit()}
        />
        <View className="flex-row flex-wrap items-center justify-center">
          <Text className="text-ink-secondary type-caption">
            Already have an account?
          </Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Sign in"
            accessibilityState={{ disabled: submitting }}
            disabled={submitting}
            onPress={onSignIn}
            className="min-h-target justify-center px-2"
          >
            <Text
              className={`underline type-label ${owner ? 'text-ink-owner' : 'text-action-shopper'}`}
            >
              Sign in
            </Text>
          </Pressable>
        </View>
        <TrustNote actor={actor}>{config.trustNote}</TrustNote>
      </AuthPanel>
    </AppScreen>
  );
}
