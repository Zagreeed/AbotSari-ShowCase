import { router } from 'expo-router';
import { EyeSlash } from 'phosphor-react-native';
import { View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import type { DoorKind } from '@/components/ui/storefront';
import { TabAwning } from '@/components/ui/tab-kit';
import { signInset } from '@/features/auth/components/auth-sign';
import { useSession } from '@/features/auth/session-provider';
import { useOnline } from '@/features/booking/booking-ui';
import {
  OfflineNotice,
  OfflineStrip,
  useNow,
} from '@/features/booking/payment-ui';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import {
  can,
  homeStateFor,
  missingTypes,
  nextStep,
  paperStates,
  progress,
  rejectedDocuments,
  requiredTypes,
  stampTime,
  type Application,
  type HomeState,
} from './application';
import {
  useApplication,
  useWelcomeCredits,
  useWithdraw,
} from './application-api';
import { FinePrint } from './application-ui';
import { Body, Headline, LeadScene } from './home-kit';
import { OutcomeSlip, TurnBand } from './journey/journey-kit';
import { Problem, Skeleton } from './owner-chrome';
import { dateLine, greeting } from './owner-home';
import { dayMonth } from './earnings/earnings-api';
import { useOwnerNavClearance } from './owner-nav';
import {
  CreditFan,
  CreditLine,
  DocCard,
  HOME_STAGES,
  PreStoop,
  RegStages,
  ReviewFolder,
  Sampayan,
  ShopFront,
} from './registration-kit';

const go = {
  details: () => router.push('/store-owner/application/details'),
  documents: () => router.push('/store-owner/application/documents'),
  review: () => router.push('/store-owner/application/review'),
};

/** The door under the awning for each state: Soon until approved, never a guessed word. */
const DOOR: Record<HomeState | 'loading', [DoorKind, string]> = {
  loading: ['blank', 'Checking'],
  unregistered: ['soon', 'Not open yet'],
  draft: ['soon', 'Not open yet'],
  'under-review': ['wait', 'In review'],
  correction: ['soon', 'Not open yet'],
  'not-approved': ['closed', 'Not approved'],
  approved: ['soon', 'Finish setup'],
  unknown: ['blank', 'Unknown'],
};

/**
 * Home before the store is approved ("Pagtayo ng Tindahan"). Which state it draws is the
 * application's status, read fresh from the server: a 404 is "no application yet", never "not
 * approved". The awning has no bell, because nothing feeds alerts before approval.
 */
export function ApplicationHome() {
  const session = useSession();
  const application = useApplication();
  const credits = useWelcomeCredits().data;
  const online = useOnline();
  const clearance = useOwnerNavClearance();
  const now = useNow(false);
  const app = application.data;
  const state = app === undefined ? 'loading' : homeStateFor(app);
  const [door, caption] = DOOR[state];

  let body;
  if (app === undefined)
    body = application.error ? (
      <Problem
        title="Your application could not load"
        body={application.error.message}
        retry={() => void application.refetch()}
      />
    ) : !online ? (
      <OfflineNotice consequence="Reconnect to load your store application." />
    ) : (
      <Skeleton />
    );
  else if (state === 'unregistered') body = <Unregistered credits={credits} />;
  else if (state === 'draft') body = <Draft app={app!} credits={credits} />;
  else if (state === 'under-review')
    body = <UnderReview app={app!} credits={credits} />;
  else if (state === 'correction' || state === 'not-approved')
    body = (
      <Attention
        app={app!}
        credits={credits}
        rejected={state === 'not-approved'}
      />
    );
  else
    body = (
      // `inactive`, or a status newer than this app: nothing is guessed about it.
      <Problem
        title="Your application status can't be shown"
        body="We can’t show your application’s status yet. Update AbotSari, or check again later."
        retry={() => void application.refetch()}
      />
    );

  return (
    <AppScreen
      testID="home-store-owner"
      inset={signInset('store-owner')}
      onRefresh={() => application.refetch()}
    >
      <TabAwning
        actor="store-owner"
        title={greeting(new Date(now), session.user?.name)}
        sub={dateLine(new Date(now))}
        offline={
          !online && app !== undefined ? (
            <OfflineStrip
              updatedAt={application.dataUpdatedAt}
              consequence={copy(
                state === 'unregistered'
                  ? 'Registering needs a connection.'
                  : 'A new review result will not appear until you reconnect.',
              )}
            />
          ) : undefined
        }
      >
        <PreStoop
          name={app === undefined ? undefined : (app?.name ?? null)}
          door={door}
          caption={copy(caption)}
        />
      </TabAwning>
      <View className="gap-4 py-4">{body}</View>
      <View style={{ height: clearance }} />
    </AppScreen>
  );
}

function Unregistered({ credits }: { credits?: number | null }) {
  return (
    <>
      <LeadScene tone="owner" scene={<ShopFront />}>
        <Headline
          tone="owner"
          lead={copy('Your neighbourhood ')}
          em={copy('pickup point')}
          after={copy(' starts here.')}
        />
        <Body>
          {copy(
            'Hold parcels for shoppers nearby and earn a fee for each one you hand over.',
          )}
        </Body>
        <RegStages stages={HOME_STAGES} current={-1} />
        <AppButton
          label="Register my store"
          actor="store-owner"
          arrow
          onPress={go.details}
        />
      </LeadScene>
      <CreditFan count={credits} />
      <FinePrint icon={EyeSlash} lead={copy('Reviewed before going live.')}>
        {copy('Your store appears to shoppers after approval and setup.')}
      </FinePrint>
    </>
  );
}

function Draft({
  app,
  credits,
}: {
  app: Application;
  credits?: number | null;
}) {
  const { added, total } = progress(app);
  const missing = missingTypes(app).length;
  const next = nextStep(app);
  return (
    <>
      <LeadScene
        tone="owner"
        scene={
          <>
            <View
              className="absolute left-0 top-3"
              style={{ right: theme.space[16] + theme.space[8] }}
            >
              <Sampayan types={requiredTypes(app)} states={paperStates(app)} />
            </View>
            <View className="absolute bottom-4 right-4 items-center">
              <Text
                translate={false}
                className="text-ink-owner type-tally-count"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {String(added)}
              </Text>
              <Text className="font-jakarta-extrabold text-ink-owner type-metadata">
                {copy('OF {{total}}', { total })}
              </Text>
            </View>
          </>
        }
      >
        <Headline
          tone="owner"
          lead={copy('Pick up ')}
          em={copy('where you left off')}
          after="."
        />
        <Body>
          {missing === 0
            ? copy(
                'Your store application is saved as a draft. Check it, then send it for review.',
              )
            : missing === 1
              ? copy(
                  'Your store application is saved as a draft. Add 1 more photo, then send it for review.',
                )
              : copy(
                  'Your store application is saved as a draft. Add {{count}} more photos, then send it for review.',
                  { count: missing },
                )}
        </Body>
        <RegStages stages={HOME_STAGES} current={next === 'review' ? 2 : 1} />
        <AppButton
          label="Continue application"
          actor="store-owner"
          arrow
          onPress={go[next]}
        />
      </LeadScene>
      <CreditLine count={credits} />
    </>
  );
}

function UnderReview({
  app,
  credits,
}: {
  app: Application;
  credits?: number | null;
}) {
  return (
    <>
      <LeadScene tone="warn" scene={<ReviewFolder name={app.name} />}>
        <Headline
          tone="warn"
          lead={copy('Your store is ')}
          em={copy('under review')}
          after="."
        />
        <Body>
          {app.submitted_at
            ? copy(
                'Submitted {{time}}. We’ll let you know when there’s an update.',
                { time: stampTime(app.submitted_at) },
              )
            : copy('We’ll let you know when there’s an update.')}
        </Body>
        <RegStages stages={HOME_STAGES} current={2} tone="wait" />
        <AppButton
          label="View submitted details"
          actor="store-owner"
          variant="sand"
          onPress={go.review}
        />
        {can(app, 'withdraw') && <WithdrawButton app={app} />}
      </LeadScene>
      <FinePrint icon={EyeSlash}>
        {copy('Your store is not listed to shoppers yet.')}
      </FinePrint>
      <CreditLine count={credits} />
    </>
  );
}

/** Changes requested, or not approved: the reviewer's note verbatim, and what they flagged. */
function Attention({
  app,
  credits,
  rejected,
}: {
  app: Application;
  credits?: number | null;
  rejected: boolean;
}) {
  const flagged = rejectedDocuments(app);
  const when = app.reviewed_at ? dayMonth(app.reviewed_at) : undefined;
  return (
    <>
      <TurnBand
        online
        turn={
          rejected
            ? {
                tone: 'ended',
                whose: copy('Not approved'),
                title: copy('Your application was not approved'),
                line: when,
              }
            : {
                tone: 'act',
                title:
                  flagged.length === 0
                    ? copy('Fix your application, then send it again')
                    : flagged.length === 1
                      ? copy('Retake 1 photo, then send it again')
                      : copy('Retake {{count}} photos, then send it again', {
                          count: flagged.length,
                        }),
                line: copy('Changes requested'),
              }
        }
      />
      {app.remarks ? (
        <OutcomeSlip
          from={
            when
              ? copy('Note from the review team · {{date}}', { date: when })
              : copy('Note from the review team')
          }
          said={app.remarks}
          quote
          stamp={
            rejected
              ? { label: copy('Hindi pa'), tone: 'bad' }
              : { label: copy('Ibalik'), tone: 'hold' }
          }
        />
      ) : null}
      {flagged.map((document) => (
        <DocCard
          key={document.id}
          type={document.document_type}
          document={document}
        />
      ))}
      {can(app, 'update') ? (
        <>
          {rejected ? (
            <Text className="text-ink-primary type-body-owner">
              You can fix what the team found and send it again.
            </Text>
          ) : null}
          <AppButton
            label={rejected ? 'Update and send again' : 'Fix my application'}
            actor="store-owner"
            arrow
            onPress={go[nextStep(app)]}
          />
        </>
      ) : null}
      {rejected ? null : <CreditLine count={credits} />}
    </>
  );
}

/** Pulls a submitted application back to draft; shown only while the server offers it. */
export function WithdrawButton({ app }: { app: Application }) {
  const withdraw = useWithdraw(app);
  return (
    <AppButton
      label={withdraw.busy ? 'Withdrawing…' : 'Withdraw application'}
      actor="store-owner"
      variant="ghost"
      loading={withdraw.busy}
      disabled={withdraw.busy}
      onPress={withdraw.start}
    />
  );
}
