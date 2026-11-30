import { Redirect, router } from 'expo-router';
import {
  Check,
  Crosshair,
  Eye,
  MapPin,
  Storefront,
  WarningCircle,
} from 'phosphor-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { FormField } from '@/components/ui/form-field';
import { useNarrow } from '@/components/ui/tab-kit';
import { signInset } from '@/features/auth/components/auth-sign';
import { DecorIcon, useOnline } from '@/features/booking/booking-ui';
import { elevation } from '@/features/discovery/discovery-ui';
import { lastKnownLocation } from '@/features/discovery/location';
import { MapBoundary } from '@/features/discovery/map-boundary';
import { DEFAULT_CENTER } from '@/features/discovery/use-discovery';
import type { Coordinate } from '@/features/discovery/types';
import { copy } from '@/i18n/copy';
import { warn } from '@/stores/alert-store';
import { usePinPickerStore } from '@/stores/pin-picker-store';
import { theme } from '@/theme/tokens';
import { can, type Application } from './application';
import {
  applicationApi,
  errorText,
  newKey,
  useApplication,
  useApplicationWrite,
} from './application-api';
import {
  backTo,
  FinePrint,
  Heading,
  OwnerOnly,
  OwnerPin,
  pinTip,
  useReveal,
} from './application-ui';
import { RegLoading, RegSign } from './registration-kit';

const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };

type Field = 'name' | 'address' | 'barangay' | 'city' | 'description';
type Problems = Partial<Record<Field | 'pin', string>>;

/** Store details: location first, then the name and address shoppers will see. */
export function ApplicationDetailsScreen() {
  const application = useApplication();
  const app = application.data;
  if (app && !can(app, 'update'))
    // Submitted or decided: details are read-only now, and the review page shows them.
    return <Redirect href="/store-owner/application/review" />;
  if (app !== undefined) return <DetailsForm app={app} />;
  return (
    <RegLoading
      step={0}
      error={application.error}
      retry={() => void application.refetch()}
      onBack={backTo('/store-owner/home')}
    />
  );
}

function DetailsForm({ app }: { app: Application | null }) {
  const stacked = useNarrow();
  const online = useOnline();
  const write = useApplicationWrite();
  const { scrollRef, onScroll, target, reveal } = useReveal();
  const [values, setValues] = useState<Record<Field, string>>({
    name: app?.name ?? '',
    address: app?.address ?? '',
    barangay: app?.barangay ?? '',
    city: app?.city ?? '',
    description: app?.description ?? '',
  });
  const [coordinate, setCoordinate] = useState<Coordinate | null>(
    app ? [app.longitude, app.latitude] : null,
  );
  const [revision, setRevision] = useState(0);
  // A new application opens on the owner's own area when location is already allowed.
  const [start, setStart] = useState<Coordinate>(DEFAULT_CENTER);
  const [place, setPlace] = useState<string | null>(null);
  const [errors, setErrors] = useState<Problems>({});
  const [busy, setBusy] = useState(false);
  // One key per intended create, kept across a retry so a create that did land is not made twice.
  const createKey = useRef(newKey('application'));
  const placed = coordinate !== null;
  useEffect(() => {
    if (placed) return;
    let live = true;
    void lastKnownLocation().then((found) => {
      if (!live || !found) return;
      setStart(found);
      // Moves the camera only while nothing is placed: the map follows `coordinate ?? start`.
      setRevision((r) => r + 1);
    });
    return () => {
      live = false;
    };
    // Once, on open: a pin placed later must never be pulled back here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Opens the full-screen map; the pin and its place name come back only on confirm. `locate`
   * ("Use my current location") has the map find the phone first.
   */
  function pickPin(locate: boolean) {
    usePinPickerStore.getState().open({
      start: coordinate ?? start,
      placed: coordinate !== null,
      locate,
      onConfirm: (next, near) => {
        setCoordinate(next);
        setPlace(near);
        setErrors((e) => ({ ...e, pin: undefined }));
        // The preview's camera follows the new pin.
        setRevision((r) => r + 1);
      },
    });
    router.push('/store-owner/application/pin');
  }

  const set = (field: Field) => (text: string) => {
    setValues((v) => ({ ...v, [field]: text }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  /** Shows each problem at its field and takes the owner to the first one. */
  function show(problems: Problems) {
    setErrors(problems);
    const first = Object.keys(problems)[0];
    if (first) requestAnimationFrame(() => reveal(first));
  }

  async function save() {
    if (busy) return;
    const missing: Problems = {};
    if (!coordinate) missing.pin = copy('Drop a pin on your store first.');
    if (!values.barangay.trim())
      missing.barangay = copy('Enter your barangay.');
    if (!values.city.trim()) missing.city = copy('Enter your city.');
    if (!values.name.trim()) missing.name = copy('Enter your store name.');
    if (!values.address.trim())
      missing.address = copy('Enter your street address.');
    if (Object.keys(missing).length) return show(missing);
    setBusy(true);
    const body = {
      name: values.name.trim(),
      address: values.address.trim(),
      barangay: values.barangay.trim(),
      city: values.city.trim(),
      latitude: coordinate![1],
      longitude: coordinate![0],
      description: values.description.trim() || null,
    };
    const outcome = await write(() =>
      app
        ? applicationApi.update(body)
        : applicationApi.create(body, createKey.current),
    );
    setBusy(false);
    // An unconfirmed create that the re-read shows did land is a success, not a failure.
    if (outcome.ok || (!app && outcome.fresh)) {
      router.push('/store-owner/application/documents');
      return;
    }
    const { error } = outcome;
    if (error.status === 422 && Object.keys(error.fields).length) {
      const fields: Problems = {};
      for (const [key, messages] of Object.entries(error.fields)) {
        const field = key === 'latitude' || key === 'longitude' ? 'pin' : key;
        if (messages[0]) fields[field as Field | 'pin'] = messages[0];
      }
      return show(fields);
    }
    // No field to point at: a connection problem or a refusal, said where the button is.
    warn(
      error.uncertain
        ? copy(
            'Your details may not have saved. Check your connection, then try again — nothing you typed is lost.',
          )
        : errorText(error),
      { sticky: true },
    );
  }

  const pinProblem = !coordinate && errors.pin;
  // The pin's tip marks the view centre, which is the coordinate the map reports.
  const pinTop = theme.layout.mapHeader / 2 - pinTip();
  return (
    <OwnerOnly>
      <AppScreen
        headerBleed
        inset={signInset('store-owner')}
        scrollRef={scrollRef}
        onScroll={onScroll}
        header={
          <RegSign
            name={values.name}
            sub={copy('Register your store')}
            onBack={backTo('/store-owner/home')}
            step={0}
            offline={copy('Your details cannot be saved until you reconnect.')}
          />
        }
        footer={
          <View className="gap-2">
            {!online ? (
              <Text className="text-center font-jakarta-semibold text-ink-secondary type-caption">
                Needs a connection. Nothing has been sent.
              </Text>
            ) : null}
            <AppButton
              label={busy ? 'Saving…' : 'Save and continue'}
              actor="store-owner"
              arrow
              loading={busy}
              disabled={busy}
              onPress={() => void save()}
            />
          </View>
        }
      >
        <View className="gap-4 py-4">
          <Heading
            title={copy('Where is your store?')}
            sub={copy('Help shoppers find the right place.')}
          />
          <View ref={target('pin')} collapsable={false}>
            {/* A preview of the pin, never a pan target: inside this scrolling page a live map
                fought the scroll for every drag. The pin is set on the full-screen map instead. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy(
                coordinate
                  ? 'Move your store’s pin on the map'
                  : 'Set your store’s location on the map',
              )}
              onPress={() => pickPin(false)}
              className={`h-map-header overflow-hidden rounded-panel bg-map-ownerGround ${pinProblem ? 'border-2 border-danger-foreground' : 'border border-border'}`}
            >
              <View
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                className="absolute inset-0"
              >
                <MapBoundary
                  decorative
                  tone="owner"
                  center={coordinate ?? start}
                  cameraRevision={revision}
                  stores={[]}
                  selectedId={null}
                  location={null}
                  padding={NO_PADDING}
                  onSelect={() => {}}
                  onSettle={() => {}}
                />
              </View>
              <View
                pointerEvents="none"
                className="absolute inset-x-0 items-center"
                style={{ top: pinTop }}
              >
                <OwnerPin kind={coordinate ? 'placed' : 'empty'} />
                <View
                  className="mt-2 flex-row items-center gap-1 rounded-pill bg-surface px-3 py-1"
                  style={elevation(theme.map.shadow.card)}
                >
                  <DecorIcon
                    icon={coordinate ? MapPin : Storefront}
                    size={theme.icon.small}
                    color={theme.color.text.ownerAccent}
                  />
                  <Text
                    translate={false}
                    numberOfLines={1}
                    className="font-jakarta-bold text-ink-primary type-caption"
                  >
                    {coordinate && place
                      ? copy('Near {{place}}', { place })
                      : copy('Your store')}
                  </Text>
                </View>
              </View>
            </Pressable>
            <View className="absolute inset-x-3 bottom-3 flex-row justify-end">
              {coordinate ? (
                <MapButton
                  label={copy('Move pin')}
                  onPress={() => pickPin(false)}
                />
              ) : (
                <MapButton
                  main
                  label={copy('Use my current location')}
                  onPress={() => pickPin(true)}
                />
              )}
            </View>
          </View>
          <View
            accessibilityLiveRegion="polite"
            className="-mt-1 flex-row items-start gap-2"
          >
            <DecorIcon
              icon={coordinate ? Check : pinProblem ? WarningCircle : MapPin}
              size={theme.icon.medium}
              color={
                pinProblem
                  ? theme.color.status.danger.foreground
                  : theme.color.text.ownerAccent
              }
            />
            <Text
              translate={false}
              className={`min-w-0 flex-1 font-jakarta-semibold type-caption ${pinProblem ? 'text-danger-ink' : 'text-ink-primary'}`}
            >
              {coordinate
                ? place
                  ? copy('Pin set near {{place}}. Tap the map to move it.', {
                      place,
                    })
                  : copy('Pin set. Tap the map to move it.')
                : pinProblem || copy('Or tap the map where your store is.')}
            </Text>
          </View>
          <View className={stacked ? 'gap-4' : 'flex-row gap-3'}>
            <View
              ref={target('barangay')}
              collapsable={false}
              className={stacked ? '' : 'min-w-0 flex-1'}
            >
              <FormField
                actor="store-owner"
                label={copy('Barangay')}
                value={values.barangay}
                onChangeText={set('barangay')}
                placeholder="e.g. Lahug"
                error={errors.barangay}
                autoComplete="address-line2"
                maxLength={100}
              />
            </View>
            <View
              ref={target('city')}
              collapsable={false}
              className={stacked ? '' : 'min-w-0 flex-1'}
            >
              <FormField
                actor="store-owner"
                label={copy('City')}
                value={values.city}
                onChangeText={set('city')}
                placeholder="e.g. Cebu City"
                error={errors.city}
                maxLength={100}
              />
            </View>
          </View>
          <View ref={target('name')} collapsable={false}>
            <FormField
              actor="store-owner"
              label={copy('Store name')}
              helper={copy('This goes on your sign. Watch the awning.')}
              value={values.name}
              onChangeText={set('name')}
              placeholder="e.g. Tindahan ni Rosa"
              error={errors.name}
              maxLength={200}
            />
          </View>
          <View ref={target('address')} collapsable={false}>
            <FormField
              actor="store-owner"
              variant="parcel"
              multiline
              label={copy('Street address')}
              helper={copy(
                'House number, street, or a landmark shoppers know.',
              )}
              value={values.address}
              onChangeText={set('address')}
              placeholder="House number and street"
              error={errors.address}
              autoComplete="street-address"
              maxLength={2000}
            />
          </View>
          <View ref={target('description')} collapsable={false}>
            <FormField
              actor="store-owner"
              variant="parcel"
              multiline
              label={copy('Description (optional)')}
              helper={copy('Anything shoppers should know when they visit.')}
              value={values.description}
              onChangeText={set('description')}
              placeholder="Landmarks, the gate colour, when to ring"
              error={errors.description}
              maxLength={3000}
            />
          </View>
          <FinePrint icon={Eye} lead={copy('Your public store information.')}>
            {copy('Shoppers use this to find your store.')}
          </FinePrint>
        </View>
      </AppScreen>
    </OwnerOnly>
  );
}

/** A button standing on the map preview: the big first-time locate, or the small Move pin chip. */
function MapButton({
  label,
  onPress,
  main = false,
}: {
  label: string;
  onPress: () => void;
  main?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className={`min-h-target flex-row items-center justify-center gap-2 rounded-card bg-surface px-4 active:bg-canvas ${main ? 'flex-1 border-2 border-action-owner' : ''}`}
      style={elevation(theme.map.shadow.card)}
    >
      <DecorIcon
        icon={Crosshair}
        size={theme.icon.medium}
        color={theme.color.text.ownerAccent}
      />
      <Text className="font-jakarta-bold text-ink-owner type-caption">
        {label}
      </Text>
    </Pressable>
  );
}
