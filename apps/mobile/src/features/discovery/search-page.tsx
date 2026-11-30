import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowClockwise,
  ArrowLeft,
  ArrowRight,
  CaretRight,
  Crosshair,
  MagnifyingGlass,
  Star,
  WarningCircle,
  X,
} from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { Valance } from '@/components/ui/valance';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { NEARBY_RADIUS_KM } from './discovery-state';
import {
  AVAILABILITY,
  AvailabilityFilters,
  distanceLabel,
  StatusWord,
} from './discovery-ui';
import { Medallion, money } from './nearby-store-card';
import type { AddressResult, Availability, NearbyStore } from './types';

/** How many nearby stores lead the page before anything is typed. */
const NEAR_YOU = 3;

/** The part of `text` that matches `query`, drawn on a peach highlight. */
function Highlight({
  text,
  query,
  className,
}: {
  text: string;
  query: string;
  className: string;
}) {
  const q = query.trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0)
    return (
      <Text translate={false} className={className}>
        {text}
      </Text>
    );
  return (
    <Text translate={false} className={className}>
      {text.slice(0, at)}
      <Text className="rounded-control bg-accent-peach text-ink-primary">
        {text.slice(at, at + q.length)}
      </Text>
      {text.slice(at + q.length)}
    </Text>
  );
}

function StoreRow({
  store,
  query,
  divided,
  onPress,
}: {
  store: NearbyStore;
  query: string;
  divided: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy(
        '{{name}}, {{status}}, {{distance}}, from {{fee}}',
        {
          name: store.name,
          status: copy(AVAILABILITY[store.availability].en),
          distance: distanceLabel(store.distanceKm),
          fee: money(store.fee),
        },
      )}
      onPress={onPress}
      testID={`search-store-${store.id}`}
      className={`min-h-16 flex-row items-center gap-3 py-3 active:bg-panel-shopper ${divided ? 'border-t border-border' : ''}`}
    >
      <Medallion store={store} size={theme.space[10] + theme.space[1]} />
      <View className="min-w-0 flex-1 gap-1">
        <Highlight
          text={store.name}
          query={query}
          className="text-ink-primary type-card-title"
        />
        <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
          <StatusWord status={store.availability} english />
          <View className="flex-row items-center gap-1">
            {store.rating !== null ? (
              <Star
                size={theme.icon.small}
                weight="fill"
                color={theme.color.accent.amber}
              />
            ) : null}
            <Text className="text-ink-secondary type-metadata">
              {store.rating !== null ? String(store.rating) : copy('Not rated')}
            </Text>
          </View>
        </View>
      </View>
      <View className="items-end">
        <Text translate={false} className="text-ink-primary type-card-title">
          {distanceLabel(store.distanceKm)}
        </Text>
        <Text translate={false} className="text-ink-secondary type-metadata">
          {copy('From {{fee}}', { fee: money(store.fee) })}
        </Text>
      </View>
    </Pressable>
  );
}

/** A place as a street-name plate: the name up to the first comma, then where it is. */
function PlaceRow({
  place,
  query,
  divided,
  onPress,
}: {
  place: AddressResult;
  query: string;
  divided: boolean;
  onPress: () => void;
}) {
  const cut = place.label.indexOf(',');
  const name = cut < 0 ? place.label : place.label.slice(0, cut);
  const where = cut < 0 ? '' : place.label.slice(cut + 1).trim();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy('Move the map to {{place}}', {
        place: place.label,
      })}
      onPress={onPress}
      className={`min-h-16 flex-row items-center gap-3 py-3 active:bg-panel-shopper ${divided ? 'border-t border-border' : ''}`}
    >
      <View className="min-w-0 flex-1 items-start gap-1">
        <View className="max-w-full rounded-control border-2 border-map-teal bg-surface px-2 py-1">
          <Highlight
            text={name}
            query={query}
            className="text-map-teal type-tag-word"
          />
        </View>
        {where ? (
          <Text translate={false} className="text-ink-secondary type-metadata">
            {where}
          </Text>
        ) : null}
      </View>
      <CaretRight size={theme.icon.medium} color={theme.color.text.secondary} />
    </Pressable>
  );
}

function Section({ title, aside }: { title: string; aside?: string }) {
  return (
    <View className="flex-row items-baseline justify-between gap-3 pt-4">
      <Text
        accessibilityRole="header"
        className="text-ink-primary type-section-title"
      >
        {title}
      </Text>
      {aside ? (
        <Text className="text-ink-secondary type-caption">{aside}</Text>
      ) : null}
    </View>
  );
}

/**
 * Search, as the barangay directory: a full page under its own teal sign. Stores near you lead
 * until something is typed; then store names match on the server and streets and places come
 * from the geocoder, which waits for three characters. A failed geocoder never hides store matches.
 */
export function SearchPage({
  query,
  onQuery,
  onClose,
  onClear,
  filters,
  onToggle,
  stores,
  nearby,
  more,
  places,
  placesLoading,
  placesError,
  onRetryPlaces,
  onSelect,
  onPlace,
  onShowAll,
  onReturn,
  returnLabel,
  onResetAll,
}: {
  query: string;
  onQuery: (value: string) => void;
  onClose: () => void;
  onClear: () => void;
  filters: Availability[];
  onToggle: (status: Availability) => void;
  /** Store matches for the query; the nearby list itself while nothing is typed. */
  stores: NearbyStore[];
  nearby: number;
  more: boolean;
  places: AddressResult[];
  placesLoading: boolean;
  placesError: boolean;
  onRetryPlaces: () => void;
  onSelect: (id: string) => void;
  onPlace: (place: AddressResult) => void;
  onShowAll: () => void;
  onReturn: () => void;
  returnLabel: string;
  onResetAll: () => void;
}) {
  const insets = useSafeAreaInsets();
  const typed = query.trim();
  const geocoding = typed.length >= 3;
  const none =
    geocoding &&
    !stores.length &&
    !placesLoading &&
    !placesError &&
    !places.length;
  const shown = typed ? stores : stores.slice(0, NEAR_YOU);
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      testID="search-page"
      className="absolute inset-0 bg-canvas"
    >
      <View
        className="bg-action-shopper px-4 pb-3"
        style={{ paddingTop: insets.top + theme.space[2] }}
      >
        <View className="flex-row items-center gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy('Close search')}
            onPress={onClose}
            className="h-target w-target items-center justify-center rounded-pill bg-canvas active:opacity-80"
          >
            <ArrowLeft
              size={theme.icon.standard}
              color={theme.color.text.primary}
            />
          </Pressable>
          <View className="min-h-target min-w-0 flex-1 flex-row items-center gap-2 rounded-card border-2 border-accent-peach bg-surface pl-3">
            <MagnifyingGlass
              size={theme.icon.medium}
              color={theme.map.color.teal}
            />
            <TextInput
              autoFocus
              className="min-h-target min-w-0 flex-1 text-ink-primary type-body-shopper"
              accessibilityLabel={copy('Find stores or pickup areas')}
              placeholder={copy('Find stores or pickup areas')}
              placeholderTextColor={theme.color.text.secondary}
              value={query}
              onChangeText={onQuery}
              returnKeyType="search"
              autoCorrect={false}
            />
            {query ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy('Clear search')}
                onPress={onClear}
                className="h-target w-target items-center justify-center"
              >
                <X
                  size={theme.icon.medium}
                  color={theme.color.text.secondary}
                />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
      <Valance size={theme.space[6]} />
      <View className="px-4">
        <AvailabilityFilters filters={filters} onToggle={onToggle} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-4 pb-4"
        contentContainerStyle={{
          paddingBottom: insets.bottom + theme.space[4],
        }}
      >
        {none ? (
          <View className="gap-3 py-3">
            <View className="flex-row items-start gap-3">
              <MagnifyingGlass
                size={theme.icon.medium}
                color={theme.color.text.secondary}
              />
              <View className="min-w-0 flex-1 gap-1">
                <Text translate={false} className="text-ink-primary type-label">
                  {copy('Nothing matches “{{query}}”.', { query: typed })}
                </Text>
                <Text className="text-ink-secondary type-caption">
                  {copy(
                    'No store within {{radius}} km, and no street or place by that name. Try a barangay or a street.',
                    { radius: NEARBY_RADIUS_KM },
                  )}
                </Text>
              </View>
            </View>
            <View className="flex-row">
              <AppButton
                label="Reset filters and search"
                variant="secondary"
                size="compact"
                onPress={onResetAll}
              />
            </View>
          </View>
        ) : (
          <>
            {!typed ? (
              <Pressable
                accessibilityRole="button"
                onPress={onReturn}
                className="min-h-prominent flex-row items-center gap-3 border-b border-border active:bg-panel-shopper"
              >
                <View className="h-10 w-10 items-center justify-center rounded-pill bg-tint-shopper">
                  <Crosshair
                    size={theme.icon.medium}
                    color={theme.map.color.teal}
                  />
                </View>
                <Text className="text-map-teal type-label">{returnLabel}</Text>
              </Pressable>
            ) : null}
            <Section
              title={typed ? copy('Stores') : copy('Stores near you')}
              aside={
                typed
                  ? stores.length === 1
                    ? copy('1 match')
                    : copy('{{count}} matches', { count: stores.length })
                  : copy('{{count}} within {{radius}} km', {
                      count: `${nearby}${more ? '+' : ''}`,
                      radius: NEARBY_RADIUS_KM,
                    })
              }
            />
            {shown.length ? (
              shown.map((store, i) => (
                <StoreRow
                  key={store.id}
                  store={store}
                  query={typed}
                  divided={i > 0}
                  onPress={() => onSelect(store.id)}
                />
              ))
            ) : (
              <Text className="py-3 text-ink-secondary type-caption">
                {typed
                  ? copy('No store name matches yet.')
                  : copy('No stores nearby yet.')}
              </Text>
            )}
            {!typed && stores.length > NEAR_YOU ? (
              <Pressable
                accessibilityRole="button"
                onPress={onShowAll}
                className="min-h-target flex-row items-center gap-1 self-start"
              >
                <Text className="text-map-teal type-label">
                  {copy('Show all {{count}} stores', { count: stores.length })}
                </Text>
                <ArrowRight
                  size={theme.icon.medium}
                  color={theme.map.color.teal}
                />
              </Pressable>
            ) : null}
            <Section
              title={copy('Streets and places')}
              aside={placesLoading ? copy('Searching…') : undefined}
            />
            {!geocoding ? (
              <Text className="pt-2 text-ink-secondary type-caption">
                Type at least 3 characters to search streets and places.
              </Text>
            ) : placesError ? (
              <View className="mt-2 flex-row items-start gap-3 rounded-panel bg-warning-surface p-3">
                <WarningCircle
                  size={theme.icon.medium}
                  color={theme.booking.color.scheduled}
                />
                <View className="min-w-0 flex-1 gap-2">
                  <View className="gap-1">
                    <Text className="text-ink-primary type-label">
                      Address search is unavailable.
                    </Text>
                    <Text className="text-ink-secondary type-caption">
                      You can still search store names.
                    </Text>
                  </View>
                  <View className="self-start">
                    <AppButton
                      label="Retry address search"
                      variant="secondary"
                      size="compact"
                      icon={ArrowClockwise}
                      onPress={onRetryPlaces}
                    />
                  </View>
                </View>
              </View>
            ) : placesLoading ? (
              <View
                accessible
                accessibilityLabel={copy('Searching places')}
                accessibilityState={{ busy: true }}
              >
                {[0, 1].map((i) => (
                  <View key={i} className="gap-2 py-3">
                    <View className="h-8 w-1/2 rounded-control bg-disabled-surface" />
                    <View className="h-3 w-2/5 rounded-control bg-disabled-surface" />
                  </View>
                ))}
              </View>
            ) : places.length ? (
              places.map((place, i) => (
                <PlaceRow
                  key={place.id}
                  place={place}
                  query={typed}
                  divided={i > 0}
                  onPress={() => onPlace(place)}
                />
              ))
            ) : (
              <Text className="pt-2 text-ink-secondary type-caption">
                No matching streets or places. Try a barangay or a street.
              </Text>
            )}
          </>
        )}
        <Text className="pt-4 text-ink-secondary type-metadata">
          Address search by MapTiler · © OpenStreetMap
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
