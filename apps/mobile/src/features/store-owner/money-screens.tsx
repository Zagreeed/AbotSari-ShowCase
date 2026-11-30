import type { ReactNode } from 'react';
import { View } from 'react-native';
import { ArrowClockwise, Star } from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { PinnedNote } from '@/features/review/review-ui';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { backTo, OfflineLine, OwnerOnly, WizardBar } from './application-ui';
import { useOwnerRatings } from './my-store-api';
import { Problem, Skeleton } from './owner-home-screen';

function Page({
  title,
  testID,
  onRefresh,
  footer,
  children,
}: {
  title: string;
  testID: string;
  onRefresh: () => Promise<unknown>;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <OwnerOnly>
      <AppScreen
        testID={testID}
        onRefresh={onRefresh}
        footer={footer}
        header={
          <WizardBar
            title={copy(title)}
            onBack={backTo('/store-owner/store')}
          />
        }
      >
        <View className="gap-6 py-4">
          <OfflineLine
            consequence={copy('These figures may be out of date.')}
          />
          {children}
        </View>
      </AppScreen>
    </OwnerOnly>
  );
}

function More({
  show,
  loading,
  onPress,
  label,
}: {
  show: boolean;
  loading: boolean;
  onPress: () => void;
  label: string;
}) {
  return show ? (
    <AppButton
      label={label}
      actor="store-owner"
      variant="sand"
      icon={ArrowClockwise}
      loading={loading}
      disabled={loading}
      onPress={onPress}
    />
  ) : null;
}

export function OwnerReviewsScreen() {
  const ratings = useOwnerRatings();
  const all = ratings.data?.pages.flatMap((p) => p.data) ?? [];
  const aggregate = ratings.data?.pages[0]?.meta.aggregate;
  return (
    <Page
      title="Reviews"
      testID="owner-reviews"
      onRefresh={() => ratings.refetch()}
    >
      {ratings.error && !ratings.data ? (
        <Problem
          title={copy('Reviews didn’t load')}
          body={ratings.error.message}
          retry={() => void ratings.refetch()}
          retryLabel={copy('Reload reviews')}
        />
      ) : !ratings.data ? (
        <Skeleton />
      ) : all.length === 0 ? (
        <View className="flex-row items-center gap-3 rounded-panel bg-surface p-4">
          <Star size={theme.icon.standard} color={theme.color.text.secondary} />
          <Text className="min-w-0 flex-1 text-ink-secondary type-body-owner">
            No reviews yet. Shoppers can rate you after a completed booking.
          </Text>
        </View>
      ) : (
        <>
          {aggregate && aggregate.average !== null ? (
            <Text className="text-ink-secondary type-body-owner">
              {copy(
                '{{average}} average from {{count}} shoppers, newest first',
                {
                  average: aggregate.average.toFixed(1),
                  count: aggregate.count,
                },
              )}
            </Text>
          ) : null}
          <View className="gap-6 px-2 pt-4">
            {all.map((r) => (
              <PinnedNote key={r.id} rating={r} inline />
            ))}
          </View>
          <More
            show={ratings.hasNextPage}
            loading={ratings.isFetchingNextPage}
            onPress={() => void ratings.fetchNextPage()}
            label={copy('More reviews')}
          />
        </>
      )}
    </Page>
  );
}
