import { Redirect, router } from 'expo-router';
import {
  CaretRight,
  Check,
  Clock,
  Coins,
  HandCoins,
  Package,
  SealCheck,
  ShieldCheck,
  Wallet,
  type IconProps,
} from 'phosphor-react-native';
import { useState, type ComponentType, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import { DoorSign } from '@/components/ui/storefront';
import { TabAwning } from '@/components/ui/tab-kit';
import { signInset } from '@/features/auth/components/auth-sign';
import { Hidden } from '@/features/booking/booking-line';
import { DecorIcon, useOnline } from '@/features/booking/booking-ui';
import { OfflineStrip } from '@/features/booking/payment-ui';
import { Bunting } from '@/features/welcome/duo-awning';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { hasOpenDay, needsSetup, setupValues } from './application';
import {
  errorText,
  useApplication,
  useOpenStore,
  useOwnerSettings,
} from './application-api';
import { backTo, FinePrint, Heading, OwnerOnly } from './application-ui';
import { dayMonth } from './earnings/earnings-api';
import { Problem, Skeleton } from './owner-chrome';
import { RegaloCard } from './registration-kit';

const color = theme.color;
const kraft = color.decor.kraft;
const hold = theme.booking.color.scheduled;
/** Approval is a milestone, not a handover: banderitas with no green flag. */
const MILESTONE = [
  color.action.owner,
  color.accent.peach,
  color.accent.amber,
  kraft.right,
];

/** The welcome after approval, with the credits the ledger actually granted. */
export function ApprovedScreen() {
  const application = useApplication();
  const online = useOnline();
  const app = application.data;
  if (app === null || (app && app.status !== 'approved'))
    return <Redirect href="/store-owner/home" />;
  return (
    <OwnerOnly>
      <AppScreen
        inset={signInset('store-owner')}
        footer={
          app ? (
            <AppButton
              label="Set up my store"
              actor="store-owner"
              arrow
              onPress={() => router.push('/store-owner/setup')}
            />
          ) : undefined
        }
      >
        <TabAwning
          actor="store-owner"
          title={app?.name ?? copy('Store approved')}
          sub={
            app?.reviewed_at
              ? copy('Approved · {{date}}', { date: dayMonth(app.reviewed_at) })
              : copy('Approved')
          }
          back={backTo('/store-owner/home')}
          offline={
            !online && app ? (
              <OfflineStrip
                updatedAt={application.dataUpdatedAt}
                consequence={copy('Setup needs a connection.')}
              />
            ) : undefined
          }
        >
          <View className="flex-row items-start justify-end gap-3 pt-8">
            <Hidden className="absolute inset-x-0 top-0">
              <Bunting compact colors={MILESTONE} />
            </Hidden>
            <View className="mr-2">
              <DoorSign kind="soon" caption={copy('Finish setup')} />
            </View>
          </View>
        </TabAwning>
        {app ? (
          <View className="gap-5 py-4">
            <View className="items-center gap-1">
              <Text
                accessibilityRole="header"
                translate={false}
                className="text-center font-jakarta-extrabold text-ink-primary type-screen-title"
              >
                {copy('Welcome to the ')}
                <Text className="text-ink-owner">
                  {copy('neighbourhood network')}
                </Text>
                .
              </Text>
              <Text
                translate={false}
                className="text-center text-ink-secondary type-body-owner"
              >
                {copy('{{name}} is approved.', { name: app.name })}
              </Text>
            </View>
            <RegaloCard count={app.welcome_credits} />
            <View className="flex-row items-start gap-3 rounded-panel bg-success-surface px-4 py-3">
              <Hidden>
                <View className="h-11 w-11 items-center justify-center rounded-pill border-2 border-success-foreground bg-surface">
                  <SealCheck
                    size={theme.icon.standard}
                    color={color.status.success.foreground}
                  />
                </View>
              </Hidden>
              <View className="min-w-0 flex-1 gap-1">
                <Text className="font-jakarta-extrabold text-ink-primary type-card-title">
                  Your store is verified
                </Text>
                <Text className="text-ink-on-success-surface type-body-owner">
                  {
                    'Set your hours, capacity, payments, and fees before accepting bookings.'
                  }
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View className="py-4">
            {application.error ? (
              <Problem
                title="Your store could not load"
                body={application.error.message}
                retry={() => void application.refetch()}
              />
            ) : (
              <Skeleton />
            )}
          </View>
        )}
      </AppScreen>
    </OwnerOnly>
  );
}

const edit =
  (section: 'hours' | 'capacity' | 'payments' | 'fees' | 'cod') => () =>
    router.push({
      pathname: '/store-owner/setup/[section]',
      params: { section },
    });

/** Setup: what is saved now, never sample values. Each row opens its own editor. */
export function SetupScreen() {
  const settings = useOwnerSettings();
  const application = useApplication();
  const openStore = useOpenStore();
  const online = useOnline();
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const values = settings.data ? setupValues(settings.data) : undefined;
  const ready = !!settings.data && hasOpenDay(settings.data);
  async function open() {
    if (opening) return;
    // Already open: nothing to stamp, so this is just the way back.
    if (!needsSetup(settings.data)) {
      router.dismissTo('/store-owner/home');
      return;
    }
    setOpening(true);
    setOpenError(null);
    const outcome = await openStore();
    setOpening(false);
    if (outcome.ok) router.dismissTo('/store-owner/home');
    else
      setOpenError(
        outcome.error.uncertain
          ? copy(
              'Your store may not have opened. Check your connection, then try again.',
            )
          : errorText(outcome.error),
      );
  }
  return (
    <OwnerOnly>
      <AppScreen
        inset={signInset('store-owner')}
        footer={
          <View className="gap-2">
            {openError ? (
              <InlineNotice tone="danger" message={openError} />
            ) : null}
            {settings.data && !ready ? (
              <Text className="text-center font-jakarta-semibold text-caption text-ink-secondary">
                Save your pickup hours to open your store.
              </Text>
            ) : !online ? (
              <Text className="text-center font-jakarta-semibold text-caption text-ink-secondary">
                Opening your store needs a connection.
              </Text>
            ) : null}
            <AppButton
              label={opening ? 'Opening your store…' : 'Open my store'}
              actor="store-owner"
              arrow
              loading={opening}
              // Shoppers find the store only once it is opened, and only with an open day saved.
              disabled={!ready}
              accessibilityHint={
                settings.data && !ready
                  ? copy('Save your pickup hours first.')
                  : undefined
              }
              onPress={() => void open()}
            />
          </View>
        }
      >
        <TabAwning
          actor="store-owner"
          title={copy('Store setup')}
          sub={application.data?.name}
          back={backTo('/store-owner/home')}
          offline={
            !online && settings.data ? (
              <OfflineStrip
                updatedAt={settings.dataUpdatedAt}
                consequence={copy(
                  'These are your last loaded settings. Reconnect to refresh them.',
                )}
              />
            ) : undefined
          }
        >
          <View className="flex-row items-start justify-between gap-3">
            <View className="min-w-0 flex-1 pt-3">
              <View className="flex-row items-center gap-1">
                <DecorIcon
                  icon={Clock}
                  size={theme.icon.small}
                  color={color.text.ownerAccent}
                />
                <Text className="text-ink-secondary type-metadata">Today</Text>
              </View>
              <Text className="font-jakarta-bold text-ink-secondary type-card-title">
                Not open yet
              </Text>
            </View>
            <View className="mr-2">
              <DoorSign
                kind="closed"
                caption={copy(ready ? 'Ready to open' : 'Not open yet')}
              />
            </View>
          </View>
        </TabAwning>
        <View className="gap-4 py-4">
          <Heading
            title={copy('A few details, then you’re ready.')}
            sub={copy('Make your store work for you.')}
          />
          {values ? (
            <SetupPlacard>
              <SetupRow
                icon={Clock}
                title="Pickup hours"
                value={values.hours}
                need={!ready}
                done={ready}
                onPress={edit('hours')}
              />
              <SetupRow
                icon={Package}
                title="Parcel capacity"
                value={values.capacity}
                onPress={edit('capacity')}
              />
              <SetupRow
                icon={Wallet}
                title="Payment methods"
                value={values.payments}
                onPress={edit('payments')}
              />
              <SetupRow
                icon={Coins}
                title="Parcel fees"
                value={values.fees}
                onPress={edit('fees')}
              />
              <SetupRow
                icon={HandCoins}
                title="COD options"
                value={values.cod}
                onPress={edit('cod')}
              />
            </SetupPlacard>
          ) : settings.error ? (
            <Problem
              title="Your store settings could not load"
              body={settings.error.message}
              retry={() => void settings.refetch()}
            />
          ) : (
            <Skeleton />
          )}
          <FinePrint
            icon={ShieldCheck}
            lead={copy('Confirm before going live.')}
          >
            {copy('Keep your hours and available space accurate.')}
          </FinePrint>
        </View>
      </AppScreen>
    </OwnerOnly>
  );
}

/** "Bago magbukas": the placard of what is left before opening, hung from a nail. */
function SetupPlacard({ children }: { children: ReactNode }) {
  return (
    <View className="mt-8">
      <Hidden className="absolute inset-x-0 -top-8 items-center">
        <View
          className="h-3 w-3 rounded-pill"
          style={{ backgroundColor: kraft.edge }}
        />
        <View
          className="mt-1 flex-row"
          style={{ gap: theme.space[16] + theme.space[12] }}
        >
          <View
            className="bg-decor-string"
            style={{
              width: theme.border.focus,
              height: theme.space[6] + 2,
              transform: [{ rotate: '62deg' }],
            }}
          />
          <View
            className="bg-decor-string"
            style={{
              width: theme.border.focus,
              height: theme.space[6] + 2,
              transform: [{ rotate: '-62deg' }],
            }}
          />
        </View>
      </Hidden>
      <View
        accessibilityLabel={copy('Before you open')}
        className="rounded-card border-2 border-action-owner bg-decor-notePaper pb-1 pt-5"
        style={{
          boxShadow: theme.shadow.pinnedNote,
          transform: [{ rotate: '-0.4deg' }],
        }}
      >
        <Hidden
          className="absolute inset-x-0 top-2 flex-row justify-center"
          style={{ gap: theme.space[16] + theme.space[12] }}
        >
          <View className="h-2 w-2 rounded-pill bg-canvas" />
          <View className="h-2 w-2 rounded-pill bg-canvas" />
        </Hidden>
        <View className="items-center px-4 pb-2 pt-1">
          <Text
            accessibilityRole="header"
            className="font-jakarta-extrabold text-ink-owner type-section-title"
          >
            Bago magbukas
          </Text>
          <Text className="font-jakarta-semibold text-ink-secondary type-metadata">
            Before you open
          </Text>
        </View>
        {children}
      </View>
    </View>
  );
}

function SetupRow({
  icon,
  title,
  value,
  onPress,
  need = false,
  done = false,
}: {
  icon: ComponentType<IconProps>;
  title: string;
  value: string;
  onPress: () => void;
  /** Hours before an open day is saved: the store cannot open without it. */
  need?: boolean;
  done?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        need
          ? `${copy(title)}, ${value}, ${copy('Needed to open')}`
          : `${copy(title)}, ${value}`
      }
      onPress={onPress}
      className="min-h-16 flex-row items-center gap-3 border-t border-dashed border-border-sand-edge py-3 pl-4 pr-3 active:bg-pressed-row"
    >
      <Hidden>
        <View
          className={`h-10 w-10 items-center justify-center rounded-card ${need ? 'bg-warning-surface' : 'bg-tint-owner'}`}
        >
          <DecorIcon
            icon={icon}
            size={theme.icon.standard}
            color={need ? hold : color.text.ownerAccent}
          />
        </View>
      </Hidden>
      <View className="min-w-0 flex-1">
        <Text className="font-jakarta-bold text-ink-primary type-card-title">
          {title}
        </Text>
        <Text
          translate={false}
          className={`type-caption ${need ? 'font-jakarta-bold text-booking-scheduled' : 'text-ink-secondary'}`}
        >
          {value}
        </Text>
      </View>
      {need ? (
        <Hidden>
          <View className="rounded-control border-2 border-dashed border-booking-scheduled bg-warning-surface px-2 py-1">
            <Text className="font-jakarta-extrabold text-booking-scheduled type-metadata">
              Needed to open
            </Text>
          </View>
        </Hidden>
      ) : done ? (
        <Hidden>
          <View
            className="h-8 w-8 items-center justify-center rounded-control border"
            style={{ backgroundColor: kraft.top, borderColor: kraft.edge }}
          >
            <Check size={theme.icon.small} color={hold} weight="bold" />
          </View>
        </Hidden>
      ) : (
        <DecorIcon
          icon={CaretRight}
          size={theme.icon.medium}
          color={color.text.secondary}
        />
      )}
    </Pressable>
  );
}
