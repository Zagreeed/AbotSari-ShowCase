import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowClockwise,
  Devices,
  EnvelopeSimple,
  LockSimple,
  Receipt,
  SignOut,
  UserMinus,
  WifiSlash,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { InlineNotice } from '@/components/ui/inline-notice';
import { useOnline } from '@/features/booking/booking-ui';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { authApi, AuthApiError } from '../auth-api';
import { signInset } from '../components/auth-sign';
import {
  BlockedSheet,
  CompactSign,
  Facts,
  SheetHead,
} from '../components/profile-ui';
import { useAccount } from '../profile-api';
import { useSession } from '../session-provider';

type Action = 'all' | 'close';
/**
 * Where a sheet stands. `unknown`: the request may or may not have reached the server (a timeout or
 * a dropped connection); it is never sent again until `GET /me` says what happened.
 */
type Sheet =
  | { kind: 'closed' }
  | { kind: 'confirm'; action: Action; error?: string }
  | { kind: 'unknown'; action: Action; checking: boolean; failed: boolean }
  | { kind: 'blocked'; reasons: string[] };

/**
 * Account & security: Log out on every phone, and Close account apart at the foot. Both need the
 * server, so both are disabled offline. Neither is ever retried on its own.
 */
export function AccountScreen() {
  const session = useSession();
  const online = useOnline();
  const { account } = useAccount();
  const [sheet, setSheet] = useState<Sheet>({ kind: 'closed' });
  const done = (action: Action) =>
    void session.logout({
      revoked: true,
      welcome: action === 'close',
      notice:
        action === 'all'
          ? copy('You’re signed out on every phone.')
          : undefined,
    });
  // A timed-out request is settled by reading the account: a 401 (every token gone) or an inactive
  // account means it went through; an active account answering means it did not.
  const check = async (action: Action) => {
    setSheet({ kind: 'unknown', action, checking: true, failed: false });
    try {
      const me = await authApi.account();
      if (action === 'close' && !me.is_active) return done(action);
      setSheet({
        kind: 'confirm',
        action,
        error: copy(
          action === 'all'
            ? 'You weren’t logged out. Nothing changed.'
            : 'Your account wasn’t closed. Nothing changed.',
        ),
      });
    } catch (error) {
      if (
        error instanceof AuthApiError &&
        (error.status === 401 || error.status === 403)
      )
        return done(action);
      setSheet({ kind: 'unknown', action, checking: false, failed: true });
    }
  };
  const leave = useMutation({
    mutationFn: (action: Action): Promise<unknown> =>
      action === 'all' ? authApi.logoutAll() : authApi.deactivate(),
    networkMode: 'always',
    retry: false,
    onSuccess: (_, action) => done(action),
    onError: (error, action) => {
      const failure = error instanceof AuthApiError ? error : undefined;
      if (failure?.status === 401) return done(action);
      if (
        failure?.status === 409 &&
        failure.code === 'ACCOUNT_DEACTIVATION_BLOCKED'
      )
        return setSheet({ kind: 'blocked', reasons: failure.reasons });
      if (!failure || failure.status === 0) return void check(action);
      setSheet({ kind: 'confirm', action, error: failure.message });
    },
  });
  const close = () => {
    if (!leave.isPending && !(sheet.kind === 'unknown' && sheet.checking))
      setSheet({ kind: 'closed' });
  };
  const action =
    sheet.kind === 'confirm' || sheet.kind === 'unknown'
      ? sheet.action
      : undefined;
  const busy = leave.isPending || (sheet.kind === 'unknown' && sheet.checking);
  const offlineLine = online ? null : (
    <View className="flex-row items-center gap-2">
      <WifiSlash size={theme.icon.medium} color={theme.color.text.secondary} />
      <Text className="min-w-0 flex-1 text-ink-secondary type-caption">
        Needs a connection.
      </Text>
    </View>
  );
  return (
    <AppScreen testID="account-security" inset={signInset('shopper')}>
      <CompactSign
        title="Account & security"
        sub="Where you sign out or close your account."
        onBack={() => router.back()}
      />
      <View className="gap-6 pb-6 pt-6">
        <View className="flex-row items-center gap-3 rounded-card bg-sand-well px-4 py-3">
          <EnvelopeSimple
            size={theme.icon.medium}
            color={theme.color.action.shopper}
          />
          <View className="min-w-0 flex-1">
            <Text className="text-ink-secondary type-metadata">
              Signed in as
            </Text>
            <Text
              translate={false}
              selectable
              className="font-jakarta-bold text-body-owner text-ink-primary"
            >
              {account?.email ?? ''}
            </Text>
          </View>
        </View>
        <View className="gap-3 rounded-panel border border-border bg-surface p-4">
          <View className="flex-row items-center gap-3">
            <View className="h-12 w-12 items-center justify-center rounded-pill bg-tint-shopper">
              <Devices
                size={theme.icon.medium}
                color={theme.color.action.shopper}
              />
            </View>
            <Text
              accessibilityRole="header"
              className="min-w-0 flex-1 font-jakarta-extrabold text-card-title text-ink-primary"
            >
              Log out on every phone
            </Text>
          </View>
          <Text className="font-jakarta-medium text-body-owner text-ink-secondary">
            Signs you out here and on any other phone using this account. Your
            bookings stay as they are.
          </Text>
          {offlineLine}
          <AppButton
            label="Log out on every phone"
            variant="secondary"
            icon={SignOut}
            disabled={!online}
            onPress={() => setSheet({ kind: 'confirm', action: 'all' })}
            testID="logout-all"
          />
        </View>
        <View className="h-0 border border-dashed border-border-add-edge" />
        <View className="gap-3 rounded-panel border-2 border-danger-foreground bg-danger-surface p-4">
          <View className="flex-row items-center gap-3">
            <View className="h-12 w-12 items-center justify-center rounded-pill bg-danger-foreground">
              <UserMinus
                size={theme.icon.medium}
                color={theme.color.text.onAction}
              />
            </View>
            <Text
              accessibilityRole="header"
              className="min-w-0 flex-1 font-jakarta-extrabold text-card-title text-danger-foreground"
            >
              Close account
            </Text>
          </View>
          <Text className="font-jakarta-medium text-body-owner text-danger-ink">
            You’re signed out everywhere and can’t sign in with this email
            again. If a booking or payment is still open, we’ll show you what to
            finish first.
          </Text>
          {offlineLine}
          <AppButton
            label="Close account"
            variant="secondary"
            tone="danger"
            icon={UserMinus}
            disabled={!online}
            onPress={() => setSheet({ kind: 'confirm', action: 'close' })}
            testID="close-account"
          />
        </View>
      </View>
      <BottomSheet
        visible={action !== undefined}
        onClose={close}
        testID={action === 'close' ? 'close-sheet' : 'logout-all-sheet'}
      >
        {action === 'close' ? (
          <>
            <SheetHead
              icon={UserMinus}
              tone="danger"
              title="Close your account?"
            />
            <Facts
              items={[
                {
                  icon: Devices,
                  text: copy('You’re signed out on every phone.'),
                },
                {
                  icon: LockSimple,
                  text: copy('You won’t be able to sign in with {{email}}.', {
                    email: account?.email ?? '',
                  }),
                },
                {
                  icon: Receipt,
                  text: copy(
                    'Past bookings stay on record for the stores that held them.',
                  ),
                },
              ]}
            />
            <Text className="text-ink-secondary type-caption">
              If a booking or payment is still open, we’ll show you what to
              finish first.
            </Text>
          </>
        ) : (
          <>
            <SheetHead
              icon={Devices}
              tone="neutral"
              title="Log out on every phone?"
            />
            <Facts
              items={[
                {
                  icon: SignOut,
                  text: copy(
                    'You’re signed out here and on any other phone using this account.',
                  ),
                },
                {
                  icon: Receipt,
                  text: copy('Your bookings stay as they are.'),
                },
              ]}
            />
          </>
        )}
        {sheet.kind === 'confirm' && sheet.error ? (
          <InlineNotice tone="danger" message={sheet.error} />
        ) : sheet.kind === 'unknown' ? (
          <InlineNotice
            tone="warning"
            message={copy(
              sheet.failed
                ? 'We couldn’t confirm what happened'
                : 'Checking what happened…',
            )}
            detail={copy(
              sheet.failed
                ? 'The request may have gone through. Check again when you’re connected; nothing is sent twice.'
                : 'The request may have gone through. Nothing is sent twice.',
            )}
          />
        ) : null}
        <View className="gap-2">
          {sheet.kind === 'unknown' ? (
            <AppButton
              label="Check again"
              variant="secondary"
              icon={ArrowClockwise}
              loading={sheet.checking}
              onPress={() => void check(sheet.action)}
              testID="check-again"
            />
          ) : (
            <AppButton
              label={
                action === 'close'
                  ? leave.isPending
                    ? 'Closing account…'
                    : 'Close account'
                  : 'Log out on every phone'
              }
              variant={action === 'close' ? 'destructive' : 'primary'}
              icon={action === 'close' ? undefined : SignOut}
              loading={leave.isPending}
              disabled={!online}
              onPress={() => action && leave.mutate(action)}
              testID="leave-confirm"
            />
          )}
          <AppButton
            label={action === 'close' ? 'Keep my account' : 'Stay signed in'}
            variant="sand"
            disabled={busy}
            onPress={close}
          />
        </View>
      </BottomSheet>
      <BlockedSheet
        visible={sheet.kind === 'blocked'}
        reasons={sheet.kind === 'blocked' ? sheet.reasons : []}
        onClose={close}
        onBookings={() => {
          setSheet({ kind: 'closed' });
          router.dismissTo('/shopper/home');
          router.push('/shopper/bookings');
        }}
      />
    </AppScreen>
  );
}
