import { copy } from '@/i18n/copy';
import { Text } from '@/components/ui/app-text';
import { useEffect, useRef, useState } from 'react';
import { TextInput, useWindowDimensions, View } from 'react-native';
import { Timer } from 'phosphor-react-native';
import { AppScreen } from '@/components/ui/app-screen';
import { AppButton } from '@/components/ui/app-button';
import { InlineNotice } from '@/components/ui/inline-notice';
import { AuthSign, signInset } from '../components/auth-sign';
import { AuthPanel } from '../components/auth-panel';
import { authActorConfig } from '../auth-config';
import type { AuthActor, AuthStatus } from '../auth-types';
import { ResendCodeButton } from '../components/resend-code-button';
import { theme } from '@/theme/tokens';

/** The server's verify failures that change the page, keyed by `errors.domain`. */
const KIND = {
  VERIFICATION_CODE_INVALID: 'wrong',
  VERIFICATION_CODE_EXPIRED: 'expired',
  VERIFICATION_ATTEMPTS_EXCEEDED: 'locked',
} as const;

type Props = {
  actor: AuthActor;
  email: string;
  resendAt: number;
  submitting: boolean;
  resending: boolean;
  status?: AuthStatus;
  /** `errors.domain` of the last failed verify, if any. */
  code?: string;
  onVerify: (code: string) => void;
  onResend: () => void;
  onSignOut: () => void;
  resendSuccess?: number;
};
export function VerifyEmailScreen({
  actor,
  email,
  resendAt,
  submitting,
  resending,
  status,
  code: failure,
  onVerify,
  onResend,
  onSignOut,
  resendSuccess = 0,
}: Props) {
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(false);
  // Typing after a wrong code takes the red off the cells; the notice stays until the next try.
  const [edited, setEdited] = useState(false);
  const input = useRef<TextInput>(null);
  const { width, fontScale } = useWindowDimensions();
  const owner = actor === 'store-owner';
  const kind = failure ? KIND[failure as keyof typeof KIND] : undefined;
  const locked = kind === 'locked';
  const resendFirst = kind === 'expired' || locked;
  const wrong = kind === 'wrong' && !edited;
  // The input stays mounted as an invisible overlay; the six cells are the only presentation at
  // every text size, and focus only marks the next cell.
  const activeCell = focused && !locked ? Math.min(code.length, 5) : -1;
  useEffect(() => {
    if (!resendSuccess) return;
    const frame = requestAnimationFrame(() => {
      setCode('');
      input.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [resendSuccess]);
  const busy = submitting || resending;
  const submit = () => {
    setEdited(false);
    onVerify(code);
  };
  const verify = (
    <AppButton
      actor={actor}
      label="Verify email"
      arrow={!resendFirst}
      shape="panel"
      variant={resendFirst ? 'secondary' : 'primary'}
      loading={submitting}
      disabled={code.length !== 6 || resending || resendFirst}
      onPress={submit}
    />
  );
  const cell = (index: number) => {
    const digit = code[index];
    return [
      'min-h-prominent min-w-0 flex-1 items-center justify-center rounded-card py-3',
      locked
        ? 'bg-disabled-surface'
        : wrong
          ? 'border-2 border-danger-foreground bg-danger-surface'
          : index === activeCell
            ? `border-2 bg-surface ${owner ? 'border-action-owner' : 'border-action-shopper'}`
            : digit
              ? owner
                ? 'bg-tint-owner'
                : 'bg-tint-shopper'
              : 'border border-border-field bg-surface',
    ].join(' ');
  };
  return (
    <AppScreen
      tone={actor}
      inset={signInset(actor)}
      testID={'verify-email-' + actor}
    >
      <AuthSign
        actor={actor}
        title="Verify your email"
        subtitle={authActorConfig[actor].verifyDescription}
        compact
        hang="mail"
      />
      <AuthPanel actor={actor} verification>
        <View className="items-center">
          <Text className="text-ink-secondary type-caption">Code sent to</Text>
          <Text
            translate={false}
            className="w-full text-center font-jakarta-semibold text-body-shopper text-ink-primary"
          >
            {email}
          </Text>
        </View>
        <View className="gap-2">
          <Text className="text-center text-ink-primary type-label">
            Enter 6-digit code
          </Text>
          <View className="relative">
            <View
              className={
                width / fontScale < 360 ? 'flex-row gap-1' : 'flex-row gap-2'
              }
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {Array.from({ length: 6 }, (_, index) => (
                <View key={index} className={cell(index)}>
                  <Text
                    translate={false}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.5}
                    className={`text-center font-jakarta-semibold text-verification-code tabular-nums ${locked ? 'text-ink-secondary' : 'text-ink-primary'}`}
                    style={{
                      fontFamily: theme.type.verificationCode.fontFamily,
                      fontSize: theme.type.verificationCode.fontSize,
                      lineHeight: theme.type.verificationCode.lineHeight,
                      textAlign: 'center',
                    }}
                  >
                    {code[index] ?? ' '}
                  </Text>
                </View>
              ))}
            </View>
            <TextInput
              ref={input}
              accessible
              importantForAccessibility="yes"
              accessibilityLabel={copy('6-digit verification code')}
              accessibilityHint={copy(
                'Enter or paste the code from your email.',
              )}
              accessibilityState={{ disabled: locked || busy }}
              value={code}
              onChangeText={(value) => {
                setEdited(true);
                setCode(value.replace(/[^0-9]/g, '').slice(0, 6));
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              keyboardType="number-pad"
              underlineColorAndroid="transparent"
              autoCorrect={false}
              autoCapitalize="none"
              editable={!busy && !locked}
              className="absolute inset-0 m-0 border-0 bg-transparent p-0 text-transparent"
              style={{ position: 'absolute', inset: 0, opacity: 0 }}
              selectionColor={
                owner
                  ? theme.color.text.ownerAccent
                  : theme.color.action.shopper
              }
              onSubmitEditing={() => {
                if (code.length === 6 && !busy && !resendFirst) submit();
              }}
            />
          </View>
          <Text className="text-center text-ink-secondary type-caption">
            {locked
              ? 'Request a new code to try again.'
              : 'Tap the code to type or paste it.'}
          </Text>
        </View>
        {status ? (
          <InlineNotice
            tone={kind === 'expired' ? 'warning' : status.tone}
            message={status.message}
          />
        ) : null}
        {resendFirst ? (
          <>
            <ResendCodeButton
              actor={actor}
              resendAt={resendAt}
              submitting={submitting}
              resending={resending}
              onResend={onResend}
              primary
            />
            {verify}
          </>
        ) : (
          <>
            {verify}
            {code.length < 6 ? (
              <Text className="-mt-2 text-center text-ink-secondary type-caption">
                Enter all 6 digits to continue.
              </Text>
            ) : null}
            <View className="flex-row flex-wrap items-center justify-center">
              <Text className="text-ink-secondary type-caption">
                {'Didn’t get it?'}
              </Text>
              <ResendCodeButton
                actor={actor}
                resendAt={resendAt}
                submitting={submitting}
                resending={resending}
                onResend={onResend}
              />
            </View>
          </>
        )}
        <View
          className={`flex-row items-start gap-3 rounded-panel px-4 py-3 ${owner ? 'bg-tint-owner' : 'bg-tint-shopper'}`}
        >
          <Timer
            size={theme.icon.standard}
            color={
              owner ? theme.color.text.ownerAccent : theme.color.action.shopper
            }
          />
          <View className="min-w-0 flex-1">
            <Text className="text-ink-primary type-label">
              Valid for 15 minutes
            </Text>
            <Text className="text-ink-secondary type-caption">
              For your security, you have up to five attempts.
            </Text>
          </View>
        </View>
        <View className="items-center gap-1 border-t border-border pt-2">
          <AppButton
            actor={actor}
            label="Sign out"
            variant="ghost"
            size="compact"
            disabled={busy}
            onPress={onSignOut}
          />
          <Text className="text-center text-ink-secondary type-caption">
            {
              'Switch apps to check your email, then come back here. Signing out means you’ll need to sign in again.'
            }
          </Text>
        </View>
      </AuthPanel>
    </AppScreen>
  );
}
