import { Redirect, router } from 'expo-router';
import {
  ArrowClockwise,
  Camera,
  CheckCircle,
  Image as ImageIcon,
  Trash,
} from 'phosphor-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { signInset } from '@/features/auth/components/auth-sign';
import { imageUpload, pickImage } from '@/features/booking/booking-native';
import { DecorIcon, StatusChip } from '@/features/booking/booking-ui';
import { copy } from '@/i18n/copy';
import { decide } from '@/stores/decision-store';
import { theme } from '@/theme/tokens';
import {
  can,
  documentFor,
  documentLabel,
  missingTypes,
  paperStates,
  rejectedDocuments,
  requiredTypes,
  type AppDocument,
  type Application,
} from './application';
import {
  applicationApi,
  errorText,
  newKey,
  useApplication,
  useApplicationWrite,
  type UploadFile,
} from './application-api';
import { backTo, FinePrint, Heading, OwnerOnly } from './application-ui';
import { TurnBand } from './journey/journey-kit';
import { DocCard, RegLoading, RegSign, Sampayan } from './registration-kit';

export function ApplicationDocumentsScreen() {
  const application = useApplication();
  const app = application.data;
  if (app === null) return <Redirect href="/store-owner/application/details" />;
  if (app && !can(app, 'upload_document'))
    return <Redirect href="/store-owner/application/review" />;
  if (app)
    return (
      <OwnerOnly>
        <Documents app={app} />
      </OwnerOnly>
    );
  return (
    <RegLoading
      step={1}
      error={application.error}
      retry={() => void application.refetch()}
      onBack={backTo('/store-owner/home')}
    />
  );
}

/** A failed upload kept with its key, so trying again repeats the same request, never a new one. */
type Pending = { file: UploadFile; key: string };

function Documents({ app }: { app: Application }) {
  const write = useApplicationWrite();
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Record<string, Pending>>({});
  const missing = missingTypes(app);
  const anyBusy = Object.values(uploading).some(Boolean);

  const mark = (type: string, problem?: string, retry?: Pending) => {
    setProblems((p) => ({ ...p, [type]: problem ?? '' }));
    setPending((p) => {
      const next = { ...p };
      if (retry) next[type] = retry;
      else delete next[type];
      return next;
    });
  };

  async function upload(type: string, { file, key }: Pending) {
    const before = documentFor(app, type)?.id;
    setUploading((u) => ({ ...u, [type]: true }));
    mark(type);
    const outcome = await write(() => applicationApi.upload(type, file, key));
    setUploading((u) => ({ ...u, [type]: false }));
    if (outcome.ok) return;
    // Unconfirmed, but the re-read shows a new document of this type: it landed.
    const after = outcome.fresh && documentFor(outcome.fresh, type)?.id;
    if (outcome.error.uncertain && after && after !== before) return;
    mark(
      type,
      outcome.error.uncertain
        ? copy(
            'The upload was not confirmed. Try again to send the same photo.',
          )
        : (outcome.error.fields.document?.[0] ?? errorText(outcome.error)),
      outcome.error.uncertain ? { file, key } : undefined,
    );
  }

  async function pick(type: string, source: 'camera' | 'library') {
    try {
      const picked = await pickImage(source);
      if (picked.canceled || !picked.assets[0]) return;
      // Named for its document, e.g. "government-id.jpg": a camera shot's own name is a UUID.
      const file = imageUpload(
        { uri: picked.assets[0].uri },
        `${type.replace(/_/g, '-')}.jpg`,
      );
      if (!file)
        return mark(
          type,
          copy('Choose a JPG, PNG or WebP photo no larger than 5 MB.'),
        );
      await upload(type, { file, key: newKey(`document-${type}`) });
    } catch (error) {
      mark(type, (error as Error).message);
    }
  }

  function remove(document: AppDocument) {
    const label = documentLabel(document.document_type);
    decide({
      title: copy('Remove {{document}}?', { document: label }),
      message: copy(
        'The photo is removed from your application. Add a new one before you submit.',
      ),
      record: document.original_name,
      icon: Trash,
      confirmLabel: copy('Remove photo'),
      cancelLabel: copy('Keep photo'),
      onConfirm: () =>
        void write(() => applicationApi.remove(document.id)).then((outcome) => {
          if (outcome.ok) return;
          const gone =
            outcome.fresh &&
            !outcome.fresh.documents?.some((d) => d.id === document.id);
          if (!gone)
            mark(
              document.document_type,
              outcome.error.uncertain
                ? copy(
                    'Removing was not confirmed. Check the photo above before trying again.',
                  )
                : errorText(outcome.error),
            );
        }),
    });
  }

  const types = requiredTypes(app);
  const flagged = rejectedDocuments(app);
  const fixing = flagged.length > 0;
  const isRejected = (type: string) =>
    documentFor(app, type)?.review_status === 'rejected';
  // Fixing: the rejected papers lead; the rest still stand behind them.
  const order = fixing
    ? [...types.filter(isRejected), ...types.filter((t) => !isRejected(t))]
    : types;
  const added = types.length - missing.length;
  return (
    <AppScreen
      headerBleed
      inset={signInset('store-owner')}
      header={
        <RegSign
          name={app.name}
          sub={copy(fixing ? 'Fix your application' : 'Register your store')}
          onBack={backTo('/store-owner/application/details')}
          step={1}
          offline={copy('Photos cannot be uploaded until you reconnect.')}
        />
      }
      footer={
        <View className="gap-2">
          {missing.length > 0 && (
            <Text
              translate={false}
              className="text-center font-jakarta-semibold text-ink-secondary type-caption"
            >
              {missing.length === 1
                ? copy('Add 1 more photo to continue.')
                : copy('Add {{count}} more photos to continue.', {
                    count: missing.length,
                  })}
            </Text>
          )}
          <AppButton
            label="Review application"
            actor="store-owner"
            arrow
            disabled={missing.length > 0 || anyBusy}
            accessibilityHint={
              missing.length > 0
                ? copy('Add every document photo first.')
                : undefined
            }
            onPress={() => router.push('/store-owner/application/review')}
          />
        </View>
      }
    >
      <View className="gap-4 py-4">
        {fixing ? (
          <TurnBand
            online
            turn={{
              tone: 'act',
              title:
                flagged.length === 1
                  ? copy('Retake the {{document}}', {
                      document: documentLabel(
                        flagged[0]!.document_type,
                      ).toLowerCase(),
                    })
                  : copy('Retake {{count}} photos', {
                      count: flagged.length,
                    }),
              line: copy('The rest still stands'),
            }}
          />
        ) : (
          <Heading
            title={copy('Verification documents')}
            sub={copy('These files are only for private review.')}
          />
        )}
        <Sampayan types={types} states={paperStates(app, uploading)} />
        <View className="-mt-2 flex-row flex-wrap items-center justify-between gap-3">
          <Text
            translate={false}
            className="font-jakarta-extrabold text-ink-primary type-section-title"
          >
            {missing.length === 0 ? (
              copy('All {{count}} photos added', { count: types.length })
            ) : (
              <>
                <Text className="text-ink-owner">{String(added)}</Text>
                {copy(' of {{total}} photos added', { total: types.length })}
              </>
            )}
          </Text>
          {missing.length === 0 ? (
            <StatusChip label="Ready" icon={CheckCircle} tone="success" />
          ) : null}
        </View>
        {order.map((type) => {
          const document = documentFor(app, type);
          const label = documentLabel(type);
          const rejected = document?.review_status === 'rejected';
          const retry = pending[type];
          return (
            <DocCard
              key={type}
              type={type}
              document={document}
              uploading={!!uploading[type]}
              problem={problems[type]}
            >
              {uploading[type] ? null : retry ? (
                <AppButton
                  label="Try again"
                  actor="store-owner"
                  variant="secondary"
                  size="compact"
                  icon={ArrowClockwise}
                  accessibilityLabel={copy('Try uploading {{document}} again', {
                    document: label,
                  })}
                  onPress={() => void upload(type, retry)}
                />
              ) : document && !rejected ? (
                <View className="flex-row flex-wrap gap-2">
                  <Bare
                    icon={Camera}
                    label="Retake"
                    name={copy('Retake {{document}}', { document: label })}
                    onPress={() => void pick(type, 'camera')}
                  />
                  {can(app, 'delete_document') && (
                    <Bare
                      icon={Trash}
                      label="Remove"
                      danger
                      name={copy('Remove {{document}}', { document: label })}
                      onPress={() => remove(document)}
                    />
                  )}
                </View>
              ) : (
                <View className="flex-row flex-wrap gap-2">
                  <View className="min-w-0 flex-1">
                    <AppButton
                      label={rejected ? 'Retake photo' : 'Take photo'}
                      actor="store-owner"
                      variant={rejected ? 'primary' : 'secondary'}
                      size="compact"
                      icon={Camera}
                      accessibilityLabel={copy(
                        rejected
                          ? 'Retake {{document}}'
                          : 'Take photo of {{document}}',
                        { document: label },
                      )}
                      onPress={() => void pick(type, 'camera')}
                    />
                  </View>
                  <View className="min-w-0 flex-1">
                    <AppButton
                      label="Choose from gallery"
                      actor="store-owner"
                      variant="sand"
                      size="compact"
                      icon={ImageIcon}
                      accessibilityLabel={copy(
                        'Choose {{document}} from gallery',
                        { document: label },
                      )}
                      onPress={() => void pick(type, 'library')}
                    />
                  </View>
                </View>
              )}
            </DocCard>
          );
        })}
        <FinePrint icon={ImageIcon} lead={copy('Photos only.')}>
          {copy('JPG, PNG or WebP, up to 5 MB each.')}
        </FinePrint>
      </View>
    </AppScreen>
  );
}

/** A bare text action on a card that is already done: Retake, Remove. */
function Bare({
  icon,
  label,
  name,
  onPress,
  danger = false,
}: {
  icon: typeof Camera;
  label: string;
  name: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={onPress}
      className="min-h-target flex-row items-center gap-1 rounded-pill px-2 active:bg-canvas"
    >
      <DecorIcon
        icon={icon}
        size={theme.icon.medium}
        color={
          danger
            ? theme.color.status.danger.foreground
            : theme.color.text.ownerAccent
        }
      />
      <Text
        className={`font-jakarta-bold type-caption ${danger ? 'text-danger-foreground' : 'text-ink-owner'}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
