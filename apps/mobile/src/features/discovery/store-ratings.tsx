import { useInfiniteQuery } from '@tanstack/react-query';
import { BackHandler, Pressable, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowClockwise, ArrowLeft, Star } from 'phosphor-react-native';
import { useCallback } from 'react';
import { bookingApi } from '@/features/booking/booking-api';
import { PinnedNote } from '@/features/review/review-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';

/** A store's visible reviews, newest first: the store sheet reads the first page, the page all. */
export function useStoreRatings(storeId: number, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['store-ratings', storeId],
    enabled,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => bookingApi.ratings(storeId, pageParam),
    getNextPageParam: (page) =>
      page.meta.current_page < page.meta.last_page
        ? page.meta.current_page + 1
        : undefined,
  });
}

/** The newest reviews as pinned notes, with their loading, failed and empty states. */
export function ReviewNotes({
  storeId,
  limit,
}: {
  storeId: number;
  /** Shows only the first few; omitted, every loaded page plus "More reviews". */
  limit?: number;
}) {
  const ratings = useStoreRatings(storeId);
  const all = ratings.data?.pages.flatMap((p) => p.data) ?? [];
  const shown = limit ? all.slice(0, limit) : all;
  if (ratings.isPending)
    return (
      <View
        accessible
        accessibilityLabel={copy('Loading reviews')}
        accessibilityState={{ busy: true }}
        className="gap-3"
      >
        <View className="h-24 rounded-card bg-disabled-surface" />
      </View>
    );
  if (ratings.error && !all.length)
    return (
      <View className="gap-2" accessibilityLiveRegion="polite">
        <Text className="text-danger-foreground type-caption">
          Could not load reviews. Check your connection and try again.
        </Text>
        <View className="flex-row">
          <AppButton
            label="Reload reviews"
            variant="secondary"
            size="compact"
            icon={ArrowClockwise}
            onPress={() => void ratings.refetch()}
          />
        </View>
      </View>
    );
  if (!all.length)
    return (
      <Text className="text-ink-secondary type-caption">
        No reviews yet. Shoppers can review a store after a completed booking.
      </Text>
    );
  return (
    <View className="gap-6 px-1 pt-4">
      {shown.map((review) => (
        <PinnedNote key={review.id} rating={review} inline />
      ))}
      {!limit && ratings.hasNextPage ? (
        <AppButton
          label="More reviews"
          variant="secondary"
          loading={ratings.isFetchingNextPage}
          disabled={ratings.isFetchingNextPage}
          onPress={() => void ratings.fetchNextPage()}
        />
      ) : null}
    </View>
  );
}

/** Every review of one store, newest first. Back returns to the map with the store still open. */
export function StoreReviewsScreen() {
  const params = useLocalSearchParams<{ store: string; name?: string }>();
  const storeId = Number(params.store);
  const ratings = useStoreRatings(storeId);
  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/shopper/home');
  }, []);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        back();
        return true;
      });
      return () => sub.remove();
    }, [back]),
  );
  return (
    <AppScreen
      testID="store-reviews"
      onRefresh={() => ratings.refetch()}
      header={
        <View className="min-h-prominent flex-row items-center gap-2 pb-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy('Back')}
            onPress={back}
            className="h-target w-target items-center justify-center rounded-pill active:bg-surface"
          >
            <ArrowLeft
              size={theme.icon.standard}
              color={theme.color.text.primary}
            />
          </Pressable>
          <View className="min-w-0 flex-1">
            <Text className="font-jakarta-bold text-section-title text-ink-primary">
              Reviews
            </Text>
            {params.name ? (
              <Text
                translate={false}
                className="text-ink-secondary type-caption"
              >
                {params.name}
              </Text>
            ) : null}
          </View>
          <Star
            size={theme.icon.medium}
            weight="fill"
            color={theme.color.accent.amber}
          />
        </View>
      }
    >
      <View className="py-4">
        <ReviewNotes storeId={storeId} />
      </View>
    </AppScreen>
  );
}
