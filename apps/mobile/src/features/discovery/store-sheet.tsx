import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Pressable,
  ScrollView,
  ToastAndroid,
  View,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useAnimatedScrollHandler,
  useAnimatedProps,
  cancelAnimation,
  Easing,
  useReducedMotion,
  useSharedValue,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import {
  ArrowClockwise,
  ArrowsOut,
  CaretDown,
  CaretUp,
  Clock,
  Copy,
  Info,
  MapPin,
  Money,
  Star,
  X,
} from 'phosphor-react-native';
import { router } from 'expo-router';
import { bookingApi } from '@/features/booking/booking-api';
import { copyText } from '@/features/booking/booking-native';
import { WalletMark } from '@/features/booking/booking-ui';
import { manilaToday, methodName } from '@/features/booking/draft';
import { PAYMENT_METHODS } from '@/features/booking/wallets';
import { bookingLabels, typeVisuals } from '@/features/booking/booking-setup';
import { isoWeekday } from '@/features/store-owner/owner-home';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { PhotoViewer } from '@/components/ui/photo-viewer';
import {
  DoorSign,
  HoursList,
  Placard,
  PriceTag,
  ShopWindow,
} from '@/components/ui/storefront';
import { Valance } from '@/components/ui/valance';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { AVAILABILITY, distanceLabel } from './discovery-ui';
import { Medallion, money } from './nearby-store-card';
import { ReviewNotes } from './store-ratings';
import type { NearbyStore } from './types';
import { StorePhoto } from './store-photo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  ref?: Ref<StoreSheetHandle>;
  store: NearbyStore;
  expanded: boolean;
  previewHeight: number;
  expandedHeight: number;
  bottomInset: number;
  fromLocation: boolean;
  /** The preview still renders; only the fuller detail fetch failed. */
  detailsUnavailable?: boolean;
  /** Reads the store's details again. */
  onRetryDetails: () => void;
  onExpand: () => void;
  onBack: () => void;
  onDismiss: () => void;
  onMap: () => void;
};
export type StoreSheetHandle = { back: () => void };
export function StoreSheet({
  ref,
  store,
  expanded,
  previewHeight,
  expandedHeight,
  bottomInset,
  fromLocation,
  detailsUnavailable = false,
  onRetryDetails,
  onExpand,
  onBack,
  onDismiss,
  onMap,
}: Props) {
  const [starting, setStarting] = useState(false);
  const [bookingError, setBookingError] = useState('');
  async function startBooking() {
    setStarting(true);
    setBookingError('');
    try {
      const available = await bookingApi.availability(Number(store.id));
      // `unavailable_reasons` are internal enum names; they never reach the user.
      if (!available.is_bookable) {
        setBookingError(
          copy(
            'This store cannot accept a booking right now. Its availability may have changed.',
          ),
        );
        return;
      }
      router.push({
        pathname: '/shopper/book/[store]',
        params: { store: store.id },
      });
    } catch {
      setBookingError(
        copy(
          'Could not check this store’s availability. Check your connection and try again.',
        ),
      );
    } finally {
      setStarting(false);
    }
  }
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const previewOffset = expandedHeight - previewHeight;
  const position = useSharedValue(
    reducedMotion ? previewOffset : expandedHeight,
  );
  const start = useSharedValue(0);
  const touchX = useSharedValue(0);
  const touchY = useSharedValue(0);
  const activationOffset = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const closing = useSharedValue(false);
  const dragging = useSharedValue(false);
  const chromeTouch = useSharedValue(false);
  const footerHeight = useSharedValue(
    theme.target.prominent + theme.space[8] + bottomInset,
  );
  const scroll = useRef<ScrollView>(null);
  const title = useRef<View>(null);
  useEffect(() => () => cancelAnimation(position), [position]);
  useEffect(() => {
    if (!closing.value && !dragging.value) {
      position.set(
        withTiming(expanded ? 0 : previewOffset, {
          duration: reducedMotion ? 0 : theme.motion.navigation,
          easing: Easing.out(Easing.cubic),
        }),
      );
    }
  }, [expanded, previewOffset, position, reducedMotion, closing, dragging]);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    const timer = setTimeout(() => {
      const node = findNodeHandle(title.current);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }, theme.motion.sheet);
    return () => clearTimeout(timer);
  }, [store.id]);
  // The sheet leaves once. Dismissal never waits on the slide finishing: an interrupted slide (a
  // touch or another position write landing mid-close) used to leave the sheet parked off-screen
  // with the store still selected, so the nav, the dock and Back were all stuck.
  const left = useRef(false);
  const leave = (afterClose: () => void) => {
    if (left.current) return;
    left.current = true;
    afterClose();
  };
  const slideOut = (done: () => void) => {
    'worklet';
    closing.set(true);
    position.set(
      withTiming(
        expandedHeight,
        {
          duration: reducedMotion ? 0 : theme.motion.sheet,
          easing: Easing.out(Easing.cubic),
        },
        (finished) => {
          if (!finished) position.set(expandedHeight);
          runOnJS(done)();
        },
      ),
    );
  };
  const close = (afterClose = onDismiss) => {
    if (closing.value) return;
    const done = () => leave(afterClose);
    if (reducedMotion) {
      closing.set(true);
      position.set(expandedHeight);
      done();
      return;
    }
    slideOut(done);
  };
  const dismissed = () => leave(onDismiss);
  const back = () => {
    if (expanded) {
      scroll.current?.scrollTo({ y: 0, animated: false });
      onBack();
    } else close();
  };
  useImperativeHandle(ref, () => ({ back }));
  const settle = (target: 'expanded' | 'preview') => {
    if (target === 'expanded') onExpand();
    else {
      scroll.current?.scrollTo({ y: 0, animated: false });
      if (expanded) onBack();
    }
  };
  const nativeScroll = Gesture.Native();
  const pan = Gesture.Pan()
    .withTestId('store-sheet-pan')
    .manualActivation(true)
    .simultaneousWithExternalGesture(nativeScroll)
    .onTouchesDown((event) => {
      touchX.value = event.allTouches[0]?.absoluteX ?? 0;
      touchY.value = event.allTouches[0]?.absoluteY ?? 0;
      activationOffset.value = 0;
      const sheetTop = windowHeight - expandedHeight + position.value;
      chromeTouch.value =
        touchY.value < sheetTop + theme.target.minimum ||
        touchY.value > windowHeight - footerHeight.value;
    })
    .onTouchesMove((event, manager) => {
      if (dragging.value) return;
      if (closing.value) {
        manager.fail();
        return;
      }
      const touch = event.allTouches[0];
      if (!touch) return;
      const dy = touch.absoluteY - touchY.value;
      const dx = touch.absoluteX - touchX.value;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
        manager.fail();
      } else if (
        Math.abs(dy) > 8 &&
        (!expanded || chromeTouch.value || (dy > 0 && scrollY.value <= 1))
      ) {
        if (!dragging.value) activationOffset.value = dy;
        manager.activate();
      }
    })
    .onStart(() => {
      cancelAnimation(position);
      start.value = position.value;
      dragging.set(true);
    })
    .onUpdate((event) => {
      position.set(
        Math.max(
          0,
          Math.min(
            expandedHeight,
            start.value + event.translationY - activationOffset.value,
          ),
        ),
      );
    })
    // The gesture callback runs after touch input; runOnJS defers the ref access.
    // eslint-disable-next-line react-hooks/refs
    .onEnd((event) => {
      const projected = position.value + event.velocityY * 0.18;
      const closeThreshold = previewOffset + Math.min(100, previewHeight * 0.3);
      const target =
        position.value > closeThreshold || projected > closeThreshold
          ? 'closed'
          : projected < previewOffset / 2 ||
              (previewOffset === 0 && event.translationY < -32)
            ? 'expanded'
            : 'preview';
      dragging.set(false);
      if (target === 'closed') {
        // Starts here, on the UI thread, so no touch can slip in before the slide begins.
        if (!closing.value) slideOut(dismissed);
        return;
      }
      position.set(
        withTiming(target === 'expanded' ? 0 : previewOffset, {
          duration: reducedMotion ? 0 : theme.motion.navigation,
          easing: Easing.out(Easing.cubic),
        }),
      );
      runOnJS(settle)(target);
    })
    .onFinalize(() => {
      if (dragging.value) {
        dragging.set(false);
        position.set(
          withTiming(expanded ? 0 : previewOffset, {
            duration: reducedMotion ? 0 : theme.motion.navigation,
            easing: Easing.out(Easing.cubic),
          }),
        );
      }
    });
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: position.value }],
  }));
  const footerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.min(position.value, previewOffset) }],
  }));
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const scrollProps = useAnimatedProps(() => ({
    scrollEnabled: expanded && !dragging.value,
  }));
  const [codOpen, setCodOpen] = useState<string | null>(null);
  const look = AVAILABILITY[store.availability];
  const open = store.availability === 'Available';
  // Rates arrive as percentage strings ("2.00"); the trailing zeros say nothing to a shopper.
  const rate = (value: string) => `${Number(value)}%`;
  const cod = store.cod;
  // Both caps are booking-wide totals (CodPricingService, RequestDeferredCod), so the copy says
  // "per booking" and names who pays the courier, which is what a shopper deciding needs.
  const codRows = cod
    ? [
        {
          label: copy('Prepay COD online'),
          offered: cod.digital_prefunding_enabled,
          summary:
            Number(cod.effective_conversion_rate) > 0
              ? copy('{{rate}} fee, up to {{amount}}', {
                  rate: rate(cod.effective_conversion_rate),
                  amount: money(Number(cod.max_digital_cod_amount)),
                })
              : copy('No fee, up to {{amount}}', {
                  amount: money(Number(cod.max_digital_cod_amount)),
                }),
          full: copy(
            Number(cod.effective_conversion_rate) > 0
              ? 'Pay by {{wallets}} before delivery and the store pays your courier in cash. {{rate}} fee. Up to {{amount}} COD per booking.'
              : 'Pay by {{wallets}} before delivery and the store pays your courier in cash. No fee. Up to {{amount}} COD per booking.',
            {
              wallets: cod.supported_digital_providers
                .map(methodName)
                .join(' or '),
              rate: rate(cod.effective_conversion_rate),
              amount: money(Number(cod.max_digital_cod_amount)),
            },
          ),
        },
        {
          label: copy('Split COD payment'),
          offered: cod.digital_prefunding_enabled && cod.mixed_funding_enabled,
          summary: copy('Part cash at the store, part online'),
          full: copy(
            'Pay part of the COD in cash at the store and the rest online.',
          ),
        },
        {
          label: copy('Deferred COD'),
          offered: cod.deferred_cod_enabled,
          summary: copy('{{rate}} fee, up to {{amount}}. On-Demand only.', {
            rate: rate(cod.deferred_cod_premium_rate),
            amount: money(Number(cod.max_deferred_cod_amount)),
          }),
          full: copy(
            'The store pays your courier and you repay it in cash at pickup, plus a {{rate}} fee. Up to {{amount}} per booking. On-Demand only.',
            {
              rate: rate(cod.deferred_cod_premium_rate),
              amount: money(Number(cod.max_deferred_cod_amount)),
            },
          ),
        },
      ]
    : [];
  const today = isoWeekday(manilaToday());
  const todayLine =
    store.hours === 'Closed today' || store.hours === 'Hours not provided'
      ? copy(store.hours)
      : copy('Today {{hours}}', { hours: store.hours });
  const section = (title: string, aside?: ReactNode) => (
    <View className="min-h-6 flex-row items-center justify-between gap-3">
      <Text
        accessibilityRole="header"
        className="text-ink-primary type-section-title"
      >
        {title}
      </Text>
      {aside}
    </View>
  );
  const types = (['walk_in', 'pre_scheduled', 'on_demand'] as const).filter(
    (type) => store.bookingTypes.includes(type),
  );
  const copyAddress = () =>
    copyText(store.address, 'store address').then(
      () => {
        AccessibilityInfo.announceForAccessibility(
          copy('Store address copied'),
        );
        ToastAndroid.show(copy('Store address copied'), ToastAndroid.SHORT);
      },
      (error: Error) => ToastAndroid.show(error.message, ToastAndroid.LONG),
    );
  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        className="absolute inset-x-0 bottom-0 overflow-hidden rounded-t-map-sheet bg-canvas"
        style={[
          style,
          {
            height: expandedHeight,
            boxShadow: [
              {
                offsetX: 0,
                offsetY: theme.map.shadow.sheet.offsetY,
                blurRadius: theme.map.shadow.sheet.blur,
                color: theme.color.overlay.scrim,
              },
            ],
          },
        ]}
        testID={expanded ? 'store-sheet-expanded' : 'store-sheet-selected'}
        accessibilityViewIsModal
        onAccessibilityEscape={back}
      >
        {/* The store's own sign rises over the map; it compacts when the sheet is open. */}
        <View
          className="bg-action-shopper"
          style={{ paddingLeft: insets.left, paddingRight: insets.right }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy(
              expanded ? 'Collapse store preview' : 'Expand store preview',
            )}
            accessibilityState={{ expanded }}
            onPress={expanded ? back : onExpand}
            accessibilityActions={[
              { name: 'increment', label: copy('Expand store preview') },
              { name: 'decrement', label: copy('Collapse store preview') },
              { name: 'escape', label: copy('Dismiss store preview') },
            ]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === 'increment') onExpand();
              else if (event.nativeEvent.actionName === 'escape') close();
              else back();
            }}
            hitSlop={theme.space[2]}
            className="h-8 items-center justify-center"
          >
            <View
              style={{
                width: theme.map.layout.handleWidth,
                height: theme.map.layout.handleHeight,
              }}
              className="rounded-pill bg-sign-frame"
            />
          </Pressable>
          <View
            className={`flex-row items-center gap-3 px-4 ${expanded ? 'pb-2' : 'pb-4'}`}
          >
            <Medallion
              store={store}
              size={expanded ? theme.target.minimum : theme.target.prominent}
            />
            <View
              ref={title}
              accessible
              accessibilityRole="header"
              accessibilityLabel={store.name}
              className="min-w-0 flex-1"
            >
              <Text
                translate={false}
                className={`text-canvas ${expanded ? 'type-section-title' : 'type-auth-title'}`}
              >
                {store.name}
              </Text>
              {store.area ? (
                <Text
                  translate={false}
                  className="text-accent-peach type-label"
                >
                  {copy('Sari-sari store · {{area}}', { area: store.area })}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy('Dismiss store preview')}
              onPress={() => close()}
              testID="dismiss-store"
              className="h-target w-target items-center justify-center rounded-pill bg-canvas active:opacity-80"
            >
              <X size={theme.icon.medium} color={theme.color.text.primary} />
            </Pressable>
          </View>
        </View>
        <Valance size={theme.space[6]} />
        <GestureDetector gesture={nativeScroll}>
          <Animated.ScrollView
            ref={scroll}
            className="flex-1"
            contentContainerClassName="gap-6 pb-4"
            contentContainerStyle={{
              paddingLeft: theme.space[4] + insets.left,
              paddingRight: theme.space[4] + insets.right,
            }}
            keyboardShouldPersistTaps="handled"
            scrollEnabled={expanded}
            animatedProps={scrollProps}
            bounces={false}
            overScrollMode="never"
            onScroll={onScroll}
            scrollEventThrottle={16}
          >
            {/* The door sign hangs inside the content, so it scrolls away with it. */}
            <View className="flex-row items-start gap-3">
              <View className="min-w-0 flex-1 gap-2 pt-3">
                <View className="flex-row items-start gap-2">
                  <Star
                    weight="fill"
                    color={theme.color.accent.amber}
                    size={theme.icon.medium}
                  />
                  <Text
                    className="min-w-0 flex-1 text-ink-primary type-body-owner"
                    translate={false}
                  >
                    {store.rating === null
                      ? copy('Not rated yet · {{distance}}', {
                          distance: distanceLabel(store.distanceKm),
                        })
                      : copy(
                          '{{rating}} ({{reviews}} reviews) · {{distance}}',
                          {
                            rating: store.rating,
                            reviews: store.reviews,
                            distance: distanceLabel(store.distanceKm),
                          },
                        )}
                  </Text>
                </View>
                <View className="flex-row items-start gap-2">
                  <Clock
                    color={theme.map.color.teal}
                    size={theme.icon.medium}
                  />
                  <Text
                    className="min-w-0 flex-1 text-ink-primary type-body-owner"
                    translate={false}
                  >
                    {todayLine}
                  </Text>
                </View>
                <View className="flex-row flex-wrap gap-2 pt-1">
                  <PriceTag label={copy('Small')} amount={money(store.fee)} />
                  {store.mediumFee !== undefined ? (
                    <PriceTag
                      label={copy('Medium')}
                      amount={money(store.mediumFee)}
                    />
                  ) : null}
                </View>
                <Text className="text-ink-secondary type-metadata">
                  {fromLocation
                    ? copy('Distance from your location')
                    : copy('Distance from search area')}
                </Text>
              </View>
              <DoorSign kind={look.door} caption={copy(look.en)} />
            </View>
            {detailsUnavailable && (
              <View
                className="flex-row items-start gap-3 rounded-panel bg-warning-surface p-3"
                accessibilityLiveRegion="polite"
              >
                <Info
                  size={theme.icon.medium}
                  color={theme.booking.color.scheduled}
                />
                <View className="min-w-0 flex-1 gap-2">
                  <View className="gap-1">
                    <Text className="text-ink-primary type-label">
                      Some details could not load.
                    </Text>
                    <Text className="text-ink-secondary type-caption">
                      This is from the map listing.
                    </Text>
                  </View>
                  <View className="self-start">
                    <AppButton
                      label="Try again"
                      variant="secondary"
                      size="compact"
                      icon={ArrowClockwise}
                      onPress={onRetryDetails}
                      testID="retry-store-details"
                    />
                  </View>
                </View>
              </View>
            )}
            {/* Mounted in preview too, so a drag never remounts the details under the finger. */}
            <>
              <View className="gap-3">
                {section(copy('Booking options'))}
                {types.length ? (
                  <View className="flex-row flex-wrap gap-2">
                    {types.map((type) => {
                      const visual = typeVisuals[type];
                      const BookingIcon = visual.icon;
                      return (
                        <View
                          key={type}
                          className={`flex-row items-center gap-2 rounded-pill border py-1 pl-1 pr-3 ${visual.selected}`}
                        >
                          <View
                            className={`items-center justify-center rounded-pill p-1 ${visual.iconFill}`}
                          >
                            <BookingIcon
                              color={theme.color.text.onAction}
                              size={theme.icon.small}
                              weight="fill"
                            />
                          </View>
                          <Text className="text-ink-primary type-label">
                            {bookingLabels[type]}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <Text className="text-ink-secondary type-caption">
                    This store has no booking type open right now.
                  </Text>
                )}
                <Text className="text-ink-secondary type-caption">
                  The owner accepts your request and confirms payment before
                  activation. You arrange courier delivery.
                </Text>
              </View>
              <View className="gap-3">
                {section(copy('Payments and COD'))}
                <View className="flex-row flex-wrap gap-2">
                  {/* The wallets wear their own marks, as in the booking's payment step. */}
                  {PAYMENT_METHODS.filter((method) =>
                    (store.paymentMethods ?? []).includes(method),
                  ).map((method) => (
                    <View
                      key={method}
                      className="min-h-8 flex-row items-center gap-2 rounded-pill bg-sand-well px-3"
                    >
                      {method === 'cash' ? (
                        <Money
                          color={theme.color.text.primary}
                          size={theme.icon.small}
                        />
                      ) : (
                        <WalletMark provider={method} size={theme.icon.small} />
                      )}
                      <Text className="text-ink-primary type-metadata">
                        {methodName(method)}
                      </Text>
                    </View>
                  ))}
                </View>
                {codRows.length > 0 && (
                  <View className="rounded-panel border border-border bg-surface px-4">
                    {codRows.map((row, i) => {
                      const shown = row.offered && codOpen === row.label;
                      const head = (
                        <>
                          <View className="min-w-0 flex-1 gap-1">
                            <Text className="text-ink-primary type-label">
                              {row.label}
                            </Text>
                            <Text
                              translate={false}
                              className="text-ink-secondary type-caption"
                            >
                              {row.offered ? row.summary : copy('Not offered')}
                            </Text>
                          </View>
                          {!row.offered ? null : shown ? (
                            <CaretUp
                              size={theme.icon.medium}
                              color={theme.color.text.secondary}
                            />
                          ) : (
                            <CaretDown
                              size={theme.icon.medium}
                              color={theme.color.text.secondary}
                            />
                          )}
                        </>
                      );
                      return (
                        <View
                          key={row.label}
                          className={i > 0 ? 'border-t border-border' : ''}
                        >
                          {row.offered ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityState={{ expanded: shown }}
                              onPress={() =>
                                setCodOpen(shown ? null : row.label)
                              }
                              className="min-h-16 flex-row items-center gap-3 py-3"
                            >
                              {head}
                            </Pressable>
                          ) : (
                            <View
                              accessible
                              className="min-h-16 flex-row items-center gap-3 py-3"
                            >
                              {head}
                            </View>
                          )}
                          {shown ? (
                            <Text
                              translate={false}
                              className="pb-4 text-ink-primary type-caption"
                            >
                              {row.full}
                            </Text>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
              <View className="gap-3">
                {section(copy('Pickup hours'))}
                <Placard actor="shopper" icon={Clock} title={copy('This week')}>
                  <HoursList
                    hours={store.operatingHours}
                    today={today}
                    actor="shopper"
                  />
                  <Text className="text-ink-secondary type-caption">
                    Fees are per parcel, paid to the store. COD fees are
                    separate.
                  </Text>
                </Placard>
              </View>
              <View className="gap-3">
                {section(copy('About this store'))}
                <ShopWindow
                  actor="shopper"
                  photo={
                    store.hasPhoto ? (
                      <StorefrontPhoto storeId={store.id} name={store.name} />
                    ) : null
                  }
                  description={store.description}
                  caption={copy('From the store owner')}
                />
                <View className="min-h-16 flex-row items-center gap-3 border-t border-border py-3">
                  <Text
                    translate={false}
                    className="min-w-0 flex-1 text-ink-primary type-label"
                  >
                    {store.address}
                  </Text>
                  {/* The result is a system toast, not text in the sheet: nothing here moves. */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={copy('Copy store address')}
                    onPress={() => void copyAddress()}
                    className="min-h-target flex-row items-center gap-2 rounded-card border border-action-shopper px-3 active:bg-panel-shopper"
                  >
                    <Copy
                      color={theme.color.action.shopper}
                      size={theme.icon.small}
                    />
                    <Text className="text-action-shopper type-label">
                      Copy address
                    </Text>
                  </Pressable>
                </View>
              </View>
              <View className="gap-3">
                {section(
                  copy('Reviews'),
                  store.reviews > 0 ? (
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel={
                        store.reviews === 1
                          ? copy('See the 1 review')
                          : copy('See all {{count}} reviews', {
                              count: store.reviews,
                            })
                      }
                      onPress={() =>
                        router.push({
                          pathname: '/shopper/reviews/[store]',
                          params: { store: store.id, name: store.name },
                        })
                      }
                      className="min-h-target justify-center"
                    >
                      <Text className="text-action-shopper underline type-label">
                        See all
                      </Text>
                    </Pressable>
                  ) : null,
                )}
                {store.rating !== null ? (
                  <Text className="text-ink-secondary type-caption">
                    {store.reviews === 1
                      ? copy('{{rating}} from 1 shopper', {
                          rating: store.rating,
                        })
                      : copy('{{rating}} average from {{count}} shoppers', {
                          rating: store.rating,
                          count: store.reviews,
                        })}
                  </Text>
                ) : null}
                {/* Reviews load once the sheet is open: most visits decide without them. */}
                {expanded ? (
                  <ReviewNotes storeId={Number(store.id)} limit={2} />
                ) : null}
              </View>
            </>

            {bookingError ? (
              <Text
                accessibilityLiveRegion="polite"
                className="text-danger-foreground type-caption"
                translate={false}
              >
                {bookingError}
              </Text>
            ) : null}
          </Animated.ScrollView>
        </GestureDetector>
        <Animated.View
          className="gap-2 border-t border-border bg-canvas pt-3"
          onLayout={(event) => {
            footerHeight.value = event.nativeEvent.layout.height;
          }}
          style={[
            footerStyle,
            {
              paddingBottom: bottomInset + theme.space[5],
              paddingLeft: theme.space[4] + insets.left,
              paddingRight: theme.space[4] + insets.right,
            },
          ]}
        >
          {open ? null : (
            <Text
              accessibilityLiveRegion="polite"
              className="text-center text-ink-secondary type-caption"
            >
              This store isn’t taking bookings right now. Check back later or
              pick another store.
            </Text>
          )}
          <View className="flex-row gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy('Return to map focused on this store')}
              onPress={() => close(onMap)}
              className="h-prominent w-prominent items-center justify-center rounded-panel border border-action-shopper bg-surface active:bg-panel-shopper"
            >
              <MapPin
                size={theme.icon.standard}
                color={theme.color.action.shopper}
              />
            </Pressable>
            <View className="flex-1">
              <AppButton
                actor="shopper"
                label="Book this store"
                arrow
                loading={starting}
                disabled={!open}
                onPress={() => void startBooking()}
                testID="book-store"
              />
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** The storefront photo in the sheet. A tap opens it whole and large, growing in over the map. */
function StorefrontPhoto({
  storeId,
  name,
}: {
  storeId: NearbyStore['id'];
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const fill = { width: '100%', height: '100%' } as const;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy('View the storefront of {{name}}', { name })}
        onPress={() => setOpen(true)}
        className="h-full w-full active:opacity-80"
      >
        <StorePhoto
          storeId={storeId}
          name={name}
          style={fill}
          fallback={null}
        />
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="absolute right-2 top-2 h-8 w-8 items-center justify-center rounded-pill bg-surface"
        >
          <ArrowsOut
            size={theme.icon.small}
            color={theme.color.text.primary}
            weight="bold"
          />
        </View>
      </Pressable>
      <PhotoViewer
        actor="shopper"
        alt={copy('Storefront of {{name}}', { name })}
        open={open}
        onClose={() => setOpen(false)}
      >
        <StorePhoto
          storeId={storeId}
          name={name}
          style={fill}
          resizeMode="contain"
          fallback={null}
        />
      </PhotoViewer>
    </>
  );
}
