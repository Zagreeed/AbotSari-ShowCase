import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Camera, Images, Storefront } from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { FormField } from '@/components/ui/form-field';
import { InlineNotice } from '@/components/ui/inline-notice';
import { imageUpload, pickImage } from '@/features/booking/booking-native';
import { BookingApiError } from '@/features/booking/booking-api';
import { StorePhoto } from '@/features/discovery/store-photo';
import { copy } from '@/i18n/copy';
import { warn } from '@/stores/alert-store';
import { theme } from '@/theme/tokens';
import { errorText, newKey, type UploadFile } from './application-api';
import {
  backTo,
  Heading,
  OfflineLine,
  OwnerOnly,
  WizardBar,
} from './application-ui';
import {
  useOwnerStore,
  useUpdateStore,
  useUploadStorePhoto,
  type OwnerStore,
} from './my-store-api';
import { Problem, Skeleton } from './owner-home-screen';

const NAME_MAX = 200;
const DESCRIPTION_MAX = 2000;

/** Edit store: what shoppers see of the store. The address is fixed once approved. */
export function StoreEditScreen() {
  const store = useOwnerStore();
  return (
    <OwnerOnly>
      {store.data ? (
        <Editor store={store.data} version={store.dataUpdatedAt} />
      ) : (
        <AppScreen
          header={
            <WizardBar
              title={copy('Edit store')}
              onBack={backTo('/store-owner/store')}
            />
          }
        >
          <View className="py-4">
            {store.error ? (
              <Problem
                title={copy('Your store could not load')}
                body={store.error.message}
                retry={() => void store.refetch()}
              />
            ) : (
              <Skeleton />
            )}
          </View>
        </AppScreen>
      )}
    </OwnerOnly>
  );
}

function PhotoBlock({
  store,
  version,
}: {
  store: OwnerStore;
  version: number;
}) {
  const upload = useUploadStorePhoto();
  // One key per picked photo: a resend of the same photo after an unknown result lands once.
  const picked = useRef<{ file: UploadFile; key: string } | null>(null);
  const [status, setStatus] = useState<
    { tone: 'success' | 'danger' | 'warning'; message: string } | undefined
  >();
  async function choose(source: 'camera' | 'library') {
    setStatus(undefined);
    try {
      const picked_ = await pickImage(source);
      const asset = picked_.canceled ? undefined : picked_.assets[0];
      if (!asset) return;
      const file = imageUpload(asset, 'storefront.jpg');
      if (!file) {
        setStatus({
          tone: 'danger',
          message: copy('Choose a JPG, PNG or WebP photo of 5 MB or less.'),
        });
        return;
      }
      picked.current = { file, key: newKey('store-photo') };
      send();
    } catch (error) {
      setStatus({ tone: 'danger', message: (error as Error).message });
    }
  }
  function send() {
    if (!picked.current || upload.isPending) return;
    upload.mutate(picked.current, {
      onSuccess: () => {
        picked.current = null;
        setStatus({
          tone: 'success',
          message: copy(
            'Photo saved. It replaces your old one wherever shoppers see your store.',
          ),
        });
      },
      onError: (error) => {
        const e = error as BookingApiError;
        setStatus(
          e.uncertain
            ? {
                tone: 'warning',
                message: copy(
                  'We could not confirm the upload. Your store has been re-read; send it again only if the old photo still shows.',
                ),
              }
            : {
                tone: 'danger',
                message: Object.values(e.fields)[0]?.[0] ?? errorText(e),
              },
        );
      },
    });
  }
  const fallback = (
    <View className="h-full w-full items-center justify-center">
      <Storefront size={theme.icon.large} color={theme.color.text.secondary} />
      <Text className="text-ink-secondary type-caption">No photo yet</Text>
    </View>
  );
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="text-ink-primary type-label">
        Storefront photo
      </Text>
      <View
        className="overflow-hidden rounded-panel bg-photo-well"
        style={{ height: theme.layout.handoverPhoto }}
      >
        <StorePhoto
          storeId={store.id}
          name={store.name}
          hasPhoto={store.has_photo}
          path={`/store-owner/store/photo?v=${version}`}
          style={{ width: '100%', height: '100%' }}
          fallback={fallback}
        />
      </View>
      <Text className="text-ink-secondary type-caption">
        Shoppers see a new photo at once. Show your store’s front so they find
        it.
      </Text>
      <View className="flex-row flex-wrap gap-2">
        <AppButton
          label="Take photo"
          actor="store-owner"
          variant="secondary"
          size="compact"
          icon={Camera}
          disabled={upload.isPending}
          onPress={() => void choose('camera')}
        />
        <AppButton
          label="Choose photo"
          actor="store-owner"
          variant="secondary"
          size="compact"
          icon={Images}
          loading={upload.isPending}
          disabled={upload.isPending}
          onPress={() => void choose('library')}
          testID="choose-photo"
        />
      </View>
      {status ? (
        <InlineNotice tone={status.tone} message={status.message} />
      ) : null}
      {status?.tone === 'warning' && picked.current ? (
        <AppButton
          label="Send the same photo again"
          actor="store-owner"
          variant="sand"
          onPress={send}
          testID="resend-photo"
        />
      ) : null}
    </View>
  );
}

function Editor({ store, version }: { store: OwnerStore; version: number }) {
  const update = useUpdateStore();
  const [name, setName] = useState(store.name);
  const [description, setDescription] = useState(store.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  // The name field's place in the scroll, so the footer's notice can take the owner to it.
  const scrollRef = useRef<ScrollView>(null);
  const nameAt = useRef(0);
  const changed =
    name !== store.name || description !== (store.description ?? '');

  function submit() {
    if (update.isPending) return;
    const trimmed = name.trim();
    if (!trimmed) {
      const message = copy('Enter your store’s name.');
      setErrors({ name: message });
      warn(message, {
        sticky: true,
        action: {
          label: copy('Take me there'),
          onPress: () =>
            scrollRef.current?.scrollTo({ y: nameAt.current, animated: true }),
        },
      });
      return;
    }
    setErrors({});
    update.mutate(
      { name: trimmed, description: description.trim() || null },
      {
        // My store shows the saved name and description straight away.
        onSuccess: () => router.back(),
        onError: (error) => {
          const e = error as BookingApiError;
          const fields: Record<string, string> = {};
          for (const [key, messages] of Object.entries(e.fields))
            if (messages[0]) fields[key] = messages[0];
          setErrors(fields);
          warn(
            e.uncertain
              ? copy(
                  'Your changes may not have saved. Check your connection, then try again.',
                )
              : (Object.values(fields)[0] ?? errorText(e)),
            { sticky: true },
          );
        },
      },
    );
  }

  return (
    <AppScreen
      testID="store-edit"
      scrollRef={scrollRef}
      header={
        <WizardBar
          title={copy('Edit store')}
          onBack={backTo('/store-owner/store')}
        />
      }
      footer={
        <AppButton
          label="Save changes"
          actor="store-owner"
          loading={update.isPending}
          disabled={update.isPending || !changed}
          onPress={submit}
          testID="save-store"
        />
      }
    >
      <View className="gap-5 py-4">
        <OfflineLine
          consequence={copy('Changes cannot be saved until you reconnect.')}
        />
        <Heading
          title={copy('Your storefront')}
          sub={copy('What shoppers see on the map and on your store page.')}
        />
        <PhotoBlock store={store} version={version} />
        <View
          onLayout={(event) => {
            nameAt.current = event.nativeEvent.layout.y;
          }}
        >
          <FormField
            actor="store-owner"
            label={copy('Store name')}
            value={name}
            onChangeText={setName}
            error={errors.name}
            maxLength={NAME_MAX}
            testID="store-name"
          />
        </View>
        <FormField
          actor="store-owner"
          label={copy('What shoppers read')}
          helper={copy(
            'Landmarks, the gate color, where parcels wait. Up to 2,000 characters.',
          )}
          value={description}
          onChangeText={setDescription}
          error={errors.description}
          maxLength={DESCRIPTION_MAX}
          multiline
          testID="store-description"
        />
        <View className="gap-1 rounded-panel bg-sand-well p-4">
          <Text className="text-ink-primary type-label">Address</Text>
          <Text translate={false} className="text-ink-primary type-body-owner">
            {[store.address, store.barangay, store.city]
              .filter(Boolean)
              .join(', ')}
          </Text>
          <Text className="text-ink-secondary type-caption">
            Your address and map pin were checked when your store was approved,
            so they can’t be changed here.
          </Text>
        </View>
      </View>
    </AppScreen>
  );
}
