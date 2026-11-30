import { Pressable, View, useWindowDimensions } from 'react-native';
import { Star, Storefront } from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { PriceTag } from '@/components/ui/storefront';
import { Awning } from '@/components/ui/valance';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import {
  AVAILABILITY,
  distanceLabel,
  elevation,
  StatusWord,
} from './discovery-ui';
import type { NearbyStore } from './types';
import { StorePhoto } from './store-photo';

export const money = (amount: number) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  }).format(amount);

/** The store's round medallion: its photo, or the storefront glyph on a photo well. */
export function Medallion({
  store,
  size,
}: {
  store: Pick<NearbyStore, 'id' | 'name' | 'hasPhoto' | 'availability'>;
  size: number;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center overflow-hidden rounded-pill border-2 border-surface bg-photo-well"
      style={{
        width: size,
        height: size,
        boxShadow: theme.shadow.hangingTag,
        // A closed store's medallion is muted; its word says why.
        opacity: store.availability === 'Available' ? 1 : 0.62,
      }}
    >
      <StorePhoto
        storeId={store.id}
        name={store.name}
        hasPhoto={store.hasPhoto}
        style={{ width: '100%', height: '100%' }}
        fallback={
          <Storefront
            size={theme.icon.medium}
            color={theme.color.text.secondary}
          />
        }
      />
    </View>
  );
}

/** A stall's striped awning, in the store's status colour; grey when it is not taking bookings. */
function StallAwning({ open }: { open: boolean }) {
  const fill = open ? 'bg-action-shopper' : 'bg-border-progress-idle';
  return (
    <Awning
      classes={[fill, 'bg-canvas']}
      size={theme.space[3]}
      height={theme.space[3]}
    />
  );
}

/**
 * A nearby store as a little stall on the street: an awning in its status colour, its medallion,
 * name, rating and distance, then its lowest fee on a peach price tag beside its status word.
 */
export function NearbyStoreCard({
  store,
  onPress,
}: {
  store: NearbyStore;
  onPress: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const largeText = fontScale >= theme.layout.largeFontScale;
  const open = store.availability === 'Available';
  return (
    <Pressable
      testID={`store-card-${store.id}`}
      accessibilityRole="button"
      accessibilityLabel={copy(
        'View {{name}}, {{status}}, {{distance}}, {{rating}}, from {{fee}}',
        {
          name: store.shortName,
          status: copy(AVAILABILITY[store.availability].en),
          distance: distanceLabel(store.distanceKm),
          rating:
            store.rating === null
              ? copy('not rated yet')
              : copy('rated {{rating}}', { rating: store.rating }),
          fee: money(store.fee),
        },
      )}
      onPress={onPress}
      className="overflow-hidden rounded-panel bg-surface active:opacity-80"
      style={{
        width: largeText ? width - theme.space[4] * 4 : theme.layout.stallWidth,
        ...elevation(theme.map.shadow.card),
      }}
    >
      <StallAwning open={open} />
      <View className="absolute right-3 top-2">
        <Medallion store={store} size={theme.target.minimum} />
      </View>
      <View className="gap-1 px-4 pb-4 pt-2">
        <Text
          translate={false}
          numberOfLines={2}
          className="min-h-12 pr-12 text-ink-primary type-card-title"
        >
          {store.shortName}
        </Text>
        <View className="flex-row flex-wrap items-center gap-1">
          {store.rating !== null ? (
            <>
              <Star
                size={theme.icon.small}
                weight="fill"
                color={theme.color.accent.amber}
              />
              <Text translate={false} className="text-ink-primary type-label">
                {String(store.rating)}
              </Text>
            </>
          ) : (
            <Text className="text-ink-secondary type-caption">
              Not rated yet
            </Text>
          )}
          <Text translate={false} className="text-ink-secondary type-caption">
            {`· ${distanceLabel(store.distanceKm)}`}
          </Text>
        </View>
        <View className="flex-row flex-wrap items-center justify-between gap-2 pt-2">
          <PriceTag label={copy('From')} amount={money(store.fee)} />
          <StatusWord status={store.availability} />
        </View>
      </View>
    </Pressable>
  );
}
