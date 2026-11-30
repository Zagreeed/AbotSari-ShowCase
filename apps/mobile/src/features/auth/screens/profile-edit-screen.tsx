import { useRef, useState } from 'react';
import { type ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, LockSimple, Storefront } from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { FormField } from '@/components/ui/form-field';
import { InlineNotice } from '@/components/ui/inline-notice';
import { copy } from '@/i18n/copy';
import { useShopperShell } from '@/stores/shopper-shell-store';
import { theme } from '@/theme/tokens';
import { authApi, AuthApiError } from '../auth-api';
import { signInset } from '../components/auth-sign';
import { CompactSign } from '../components/profile-ui';
import { profileKeys, useAccount } from '../profile-api';
import { useSession } from '../session-provider';
import { normalizePhilippineMobile } from '../validation';

type Values = { firstName: string; lastName: string; mobileNumber: string };

/** What `UserResource` will make of these names: first name and last initial. A preview only. */
const counterName = (first: string, last: string) =>
  [first.trim(), last.trim() ? `${last.trim()[0]}.` : '']
    .filter(Boolean)
    .join(' ');

/**
 * Edit details: `PATCH /me` with first name, last name and mobile. The server validates; its
 * messages show verbatim under their fields. Typed values survive every failure, and a profile
 * edit is safe to send again, so a failed save simply offers Save again.
 */
export function ProfileEditScreen() {
  const session = useSession();
  const client = useQueryClient();
  const setSaved = useShopperShell((state) => state.setProfileSaved);
  const { account } = useAccount();
  const scrollRef = useRef<ScrollView>(null);
  const [values, setValues] = useState<Values>(() => ({
    firstName: account?.first_name ?? '',
    lastName: account?.last_name ?? '',
    mobileNumber: account?.mobile_number?.replace(/^\+63/, '') ?? '',
  }));
  const save = useMutation({
    mutationFn: () =>
      authApi.updateProfile({
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        mobileNumber: normalizePhilippineMobile(values.mobileNumber.trim()),
      }),
    // Offline, fail at once rather than wait paused behind a spinner.
    networkMode: 'always',
    retry: false,
    onSuccess: (user) => {
      client.setQueryData(profileKeys.account, user);
      void client.invalidateQueries({ queryKey: profileKeys.account });
      setSaved(true);
      router.back();
    },
    onError: (error) => {
      if (error instanceof AuthApiError && error.status === 401)
        return void session.logout();
      // Save is pinned to the footer; bring the notice that explains the failure into view.
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    },
  });
  const failure = save.error instanceof AuthApiError ? save.error : undefined;
  const fields = failure?.status === 422 ? failure.fields : {};
  const wrong = Object.keys(fields).length;
  const busy = save.isPending;
  const set = (key: keyof Values) => (text: string) =>
    setValues((current) => ({ ...current, [key]: text }));
  const preview = counterName(values.firstName, values.lastName);
  return (
    <AppScreen
      testID="profile-edit"
      scrollRef={scrollRef}
      inset={signInset('shopper')}
      footer={
        <AppButton
          label={busy ? 'Saving…' : 'Save details'}
          icon={Check}
          loading={busy}
          onPress={() => save.mutate()}
          testID="save-details"
        />
      }
    >
      <CompactSign
        title="Edit details"
        sub="Stores see your first name and last initial."
        onBack={() => router.back()}
      />
      <View className="gap-6 pb-6 pt-6">
        {wrong ? (
          <InlineNotice
            tone="danger"
            message={copy(
              wrong === 1
                ? '1 detail needs a fix'
                : '{{count}} details need a fix',
              { count: wrong },
            )}
            detail={copy('Nothing was saved yet.')}
          />
        ) : failure && failure.status !== 401 ? (
          <InlineNotice
            tone="warning"
            message={copy('Couldn’t save your details')}
            detail={copy(
              failure.status === 0
                ? 'Check your connection and try again. What you typed is still here.'
                : 'AbotSari had a problem. Try again. What you typed is still here.',
            )}
          />
        ) : null}
        <View
          accessible
          accessibilityLiveRegion="polite"
          className="flex-row items-center justify-between gap-3 rounded-card border border-dashed border-success-foreground bg-panel-shopper px-4 py-3"
        >
          <View className="min-w-0 flex-1 gap-1">
            <Text className="text-ink-secondary type-metadata">
              At the counter, stores will see
            </Text>
            <Text
              translate={false}
              className="font-jakarta-extrabold text-auth-title text-ink-primary"
            >
              {preview || '—'}
            </Text>
          </View>
          <Storefront
            size={theme.icon.large}
            color={theme.color.action.shopper}
          />
        </View>
        <View className="gap-5">
          <FormField
            label="First name"
            value={values.firstName}
            onChangeText={set('firstName')}
            error={fields.firstName}
            editable={!busy}
            autoComplete="given-name"
            textContentType="givenName"
            maxLength={100}
            testID="first-name"
          />
          <FormField
            label="Last name"
            value={values.lastName}
            onChangeText={set('lastName')}
            error={fields.lastName}
            editable={!busy}
            autoComplete="family-name"
            textContentType="familyName"
            maxLength={100}
            testID="last-name"
          />
          <FormField
            label="Mobile number"
            accessibilityLabel="Philippine mobile number, country code +63"
            helper="Stores use this to reach you about a parcel."
            placeholder="917 123 4567"
            value={values.mobileNumber}
            onChangeText={(text) =>
              set('mobileNumber')(
                text.replace(/^\+63[\s-]?/, '').replace(/^0(?=9)/, ''),
              )
            }
            error={fields.mobileNumber}
            editable={!busy}
            autoComplete="tel"
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            testID="mobile-number"
            leftAccessory={
              <Text className="border-r border-border pr-2 font-jakarta-semibold text-caption text-action-shopper">
                +63
              </Text>
            }
          />
          <View className="gap-2">
            <Text className="text-ink-primary type-label">Email</Text>
            <View className="flex-row items-center gap-3 rounded-card bg-sand-well px-4 py-3">
              <LockSimple
                size={theme.icon.medium}
                color={theme.color.text.secondary}
              />
              <View className="min-w-0 flex-1">
                <Text
                  translate={false}
                  selectable
                  className="text-ink-primary type-card-title"
                >
                  {account?.email ?? ''}
                </Text>
                <Text className="text-ink-secondary type-metadata">
                  Verified. Email can’t be changed in the app.
                </Text>
              </View>
            </View>
          </View>
        </View>
      </View>
    </AppScreen>
  );
}
