import { Redirect, router } from 'expo-router';
import {
  Hourglass,
  LockSimple,
  MapPin,
  PaperPlaneTilt,
  PencilSimple,
  Plus,
  ShieldCheck,
  Storefront,
} from 'phosphor-react-native';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { DoorSign } from '@/components/ui/storefront';
import { Valance } from '@/components/ui/valance';
import { signInset } from '@/features/auth/components/auth-sign';
import { Hidden, Stamp } from '@/features/booking/booking-line';
import { DecorIcon, useOnline } from '@/features/booking/booking-ui';
import { copy } from '@/i18n/copy';
import { warn } from '@/stores/alert-store';
import { theme } from '@/theme/tokens';
import {
  can,
  documentFor,
  missingTypes,
  paperStates,
  requiredTypes,
  stampTime,
  type Application,
} from './application';
import {
  applicationApi,
  errorText,
  newKey,
  useApplication,
  useApplicationWrite,
} from './application-api';
import {
  backTo,
  DocumentPhoto,
  FinePrint,
  Heading,
  OwnerOnly,
  OwnerPin,
} from './application-ui';
import { WithdrawButton } from './application-home';
import { CreditLine, RegLoading, RegSign, Sampayan } from './registration-kit';

const toDetails = () => router.push('/store-owner/application/details');
const toDocuments = () => router.push('/store-owner/application/documents');

export function ApplicationReviewScreen() {
  const application = useApplication();
  const app = application.data;
  if (app === null) return <Redirect href="/store-owner/application/details" />;
  // Step 3 opens only once step 2 is complete; a deep link or Back lands on the photos instead.
  if (app && can(app, 'submit') && missingTypes(app).length > 0)
    return <Redirect href="/store-owner/application/documents" />;
  if (app) return <Review app={app} />;
  return (
    <RegLoading
      step={2}
      error={application.error}
      retry={() => void application.refetch()}
      onBack={backTo('/store-owner/home')}
    />
  );
}

function Review({ app }: { app: Application }) {
  const write = useApplicationWrite();
  const online = useOnline();
  // Read-only whenever the server no longer offers submit: pending review, approved, or anything new.
  const readOnly = !can(app, 'submit');
  const [busy, setBusy] = useState(false);
  const submitKey = useRef(newKey('submit'));

  async function submit() {
    if (busy) return;
    setBusy(true);
    const outcome = await write(() => applicationApi.submit(submitKey.current));
    setBusy(false);
    // An unconfirmed submit that the re-read shows in review did land.
    if (outcome.ok || outcome.fresh?.status === 'pending_review') {
      router.dismissTo('/store-owner/home');
      return;
    }
    const { error } = outcome;
    // A certain refusal ends this attempt; the next one is a new request.
    if (!error.uncertain) submitKey.current = newKey('submit');
    warn(
      error.uncertain
        ? copy(
            'Your application may not have been submitted. Check your connection, then try again.',
          )
        : errorText(error),
      error.code === 'STORE_APPLICATION_DOCUMENTS_INCOMPLETE'
        ? {
            sticky: true,
            action: { label: copy('Add photos'), onPress: toDocuments },
          }
        : { sticky: true },
    );
  }

  return (
    <OwnerOnly>
      <AppScreen
        headerBleed
        inset={signInset('store-owner')}
        header={
          <RegSign
            name={app.name}
            sub={copy(
              readOnly ? 'Submitted for review' : 'Register your store',
            )}
            onBack={
              readOnly
                ? backTo('/store-owner/home')
                : backTo('/store-owner/application/documents')
            }
            step={2}
            tone={readOnly ? 'wait' : 'act'}
            offline={copy(
              readOnly
                ? 'A new review result will not appear until you reconnect.'
                : 'Your application cannot be submitted until you reconnect.',
            )}
          />
        }
        footer={
          readOnly ? undefined : (
            <View className="gap-2">
              {!online ? (
                <Text className="text-center font-jakarta-semibold text-ink-secondary type-caption">
                  Your application cannot be submitted until you reconnect.
                </Text>
              ) : null}
              <AppButton
                label={busy ? 'Sending…' : 'Submit for review'}
                actor="store-owner"
                icon={PaperPlaneTilt}
                loading={busy}
                disabled={busy}
                onPress={() => void submit()}
              />
            </View>
          )
        }
      >
        <View className="gap-4 py-4">
          <Heading
            title={copy(
              readOnly ? 'Your submitted application' : 'Your storefront',
            )}
            sub={
              readOnly
                ? app.submitted_at
                  ? copy('Submitted {{time}}.', {
                      time: stampTime(app.submitted_at),
                    })
                  : undefined
                : copy('This is how shoppers will find your store.')
            }
          />
          <StorefrontPreview app={app} locked={readOnly} />
          {readOnly ? (
            can(app, 'withdraw') ? (
              <View className="gap-1">
                <WithdrawButton app={app} />
                <Text className="text-center text-ink-secondary type-caption">
                  Withdrawing moves it back to a draft so you can change it.
                </Text>
              </View>
            ) : null
          ) : (
            <>
              <CreditLine count={app.welcome_credits} />
              <FinePrint icon={ShieldCheck} lead={copy('After you submit.')}>
                {copy(
                  'Your application goes to the review team. Track its status on Home.',
                )}
              </FinePrint>
            </>
          )}
        </View>
      </AppScreen>
    </OwnerOnly>
  );
}

/**
 * The storefront as shoppers will meet it: the name lettered on the awning, a Soon door, the
 * store photo with the description tacked on as a note, the address with its pin, and the four
 * papers. Locked once submitted: a lock where the pencil was and an In review stamp.
 */
function StorefrontPreview({
  app,
  locked,
}: {
  app: Application;
  locked: boolean;
}) {
  const photo = documentFor(app, 'store_photo');
  const types = requiredTypes(app);
  const added = types.length - missingTypes(app).length;
  const place = copy('Brgy. {{barangay}}, {{city}}', {
    barangay: app.barangay,
    city: app.city,
  });
  // The board's 22pt pin on a 56 × 48 map: its tip sits a little above the middle.
  const mini = theme.space[5] + 2;
  return (
    <View
      accessibilityLabel={copy('Storefront preview')}
      className="rounded-panel bg-surface"
      style={{ boxShadow: theme.shadow.pinnedNote }}
    >
      <View className="flex-row items-center gap-3 rounded-t-panel bg-action-owner pb-3 pl-4 pr-3 pt-4">
        <View className="min-w-0 flex-1">
          <Text
            translate={false}
            className="font-jakarta-extrabold text-ink-action type-auth-title"
          >
            {app.name}
          </Text>
          <Text
            translate={false}
            className="font-jakarta-semibold text-ink-action type-caption"
          >
            {place}
          </Text>
        </View>
        {locked ? (
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={copy('Locked while in review')}
            className="h-target w-target items-center justify-center rounded-pill border-2 border-ink-action"
          >
            <LockSimple
              size={theme.icon.medium}
              color={theme.color.text.onAction}
            />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy('Edit store details')}
            onPress={toDetails}
            className="h-target w-target items-center justify-center rounded-pill bg-canvas active:opacity-80"
          >
            <PencilSimple
              size={theme.icon.medium}
              color={theme.color.text.ownerAccent}
            />
          </Pressable>
        )}
      </View>
      <View style={{ zIndex: 2 }}>
        <Valance className="bg-action-owner" size={theme.space[6]} />
        <View className="absolute right-4 top-0">
          <DoorSign
            kind="soon"
            caption={copy(locked ? 'In review' : 'After review')}
          />
        </View>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={copy('Your storefront photo')}
        className="mx-4 mt-3 items-center justify-center overflow-hidden rounded-card bg-photo-well"
        style={{ height: theme.layout.handoverPhoto }}
      >
        {photo ? (
          <DocumentPhoto document={photo} size="fill" />
        ) : (
          <DecorIcon
            icon={Storefront}
            size={theme.icon.large}
            color={theme.color.text.secondary}
          />
        )}
        {locked ? (
          <Hidden className="absolute bottom-10 right-4">
            <Stamp label={copy('In review')} tone="hold" still />
          </Hidden>
        ) : null}
      </View>
      {app.description ? (
        <View
          className="z-10 -mt-6 ml-8 mr-4 bg-decor-notePaper px-4 pb-3 pt-4"
          style={{
            boxShadow: theme.shadow.pinnedNote,
            transform: [{ rotate: '-1deg' }],
          }}
        >
          <Hidden className="absolute -top-2 self-center">
            <View
              className="bg-decor-tape"
              style={{ width: theme.space[16], height: theme.space[4] }}
            />
          </Hidden>
          <Text className="font-jakarta-bold text-ink-secondary type-metadata">
            What shoppers read
          </Text>
          <Text
            translate={false}
            className="font-jakarta-semibold text-ink-primary type-body-owner"
          >
            {app.description}
          </Text>
        </View>
      ) : locked ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={toDetails}
          className="z-10 -mt-6 ml-8 mr-4 min-h-target flex-row items-center justify-center gap-2 rounded-card border-2 border-dashed border-border-add-edge bg-surface active:bg-canvas"
        >
          <DecorIcon
            icon={Plus}
            size={theme.icon.medium}
            color={theme.color.text.ownerAccent}
          />
          <Text className="font-jakarta-bold text-ink-owner type-caption">
            Add a description
          </Text>
        </Pressable>
      )}
      <View className="flex-row items-center gap-3 px-4 pb-1 pt-4">
        <DecorIcon
          icon={MapPin}
          size={theme.icon.standard}
          color={theme.color.text.ownerAccent}
        />
        <View className="min-w-0 flex-1">
          <Text
            translate={false}
            className="font-jakarta-bold text-ink-primary type-body-owner"
          >
            {app.address}
          </Text>
          <Text translate={false} className="text-ink-secondary type-caption">
            {place}
          </Text>
        </View>
        <Hidden>
          <View
            pointerEvents="none"
            className="overflow-hidden rounded-control border border-border bg-map-ownerGround"
            style={{
              width: theme.space[16] - theme.space[2],
              height: theme.space[12],
            }}
          >
            <View
              className="absolute inset-x-0 items-center"
              style={{ top: theme.space[1] }}
            >
              <OwnerPin kind="placed" width={mini} />
            </View>
          </View>
        </Hidden>
      </View>
      <View className="mt-2 border-t border-border px-4 pb-3 pt-1">
        <View className="min-h-target flex-row items-center justify-between gap-2">
          <Text className="font-jakarta-extrabold text-ink-primary type-card-title">
            {copy('Documents · {{added}} of {{total}}', {
              added,
              total: types.length,
            })}
          </Text>
          {locked ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy('Edit verification documents')}
              onPress={toDocuments}
              className="min-h-target flex-row items-center gap-1 rounded-pill bg-tint-owner px-3 active:opacity-80"
            >
              <DecorIcon
                icon={PencilSimple}
                size={theme.icon.small}
                color={theme.color.text.ownerAccent}
              />
              <Text className="font-jakarta-bold text-ink-owner type-caption">
                Edit
              </Text>
            </Pressable>
          )}
        </View>
        <Sampayan types={types} states={paperStates(app)} small />
        <FinePrint icon={LockSimple}>
          {copy('Only the AbotSari review team sees these photos.')}
        </FinePrint>
      </View>
      {locked && app.submitted_at ? (
        <View className="flex-row items-center gap-2 rounded-b-panel bg-warning-surface px-4 py-3">
          <DecorIcon
            icon={Hourglass}
            size={theme.icon.medium}
            color={theme.booking.color.scheduled}
          />
          <Text
            translate={false}
            className="min-w-0 flex-1 font-jakarta-bold text-booking-scheduled type-caption"
          >
            {app.status === 'pending_review'
              ? copy('Submitted {{time}}. In review.', {
                  time: stampTime(app.submitted_at),
                })
              : copy('Submitted {{time}}.', {
                  time: stampTime(app.submitted_at),
                })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
