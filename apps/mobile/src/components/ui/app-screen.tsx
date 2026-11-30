import { theme } from '@/theme/tokens';
import { StatusBar } from 'expo-status-bar';
import {
  useState,
  type PropsWithChildren,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Platform,
  RefreshControl,
  ScrollView,
  type ScrollViewProps,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  KeyboardAwareScrollView,
  KeyboardStickyView,
  useKeyboardState,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AuthActor } from '@/features/auth/auth-types';
type Props = PropsWithChildren<{
  testID?: string;
  /** Tints the page in that role's light shade; omitted, the page is the neutral cream. */
  tone?: AuthActor;
  scrollRef?: RefObject<ScrollView | null>;
  /**
   * Pinned above the scroll region: it stays put while the content scrolls under it. A hairline
   * appears beneath it only once something has actually scrolled beneath.
   */
  header?: ReactNode;
  footer?: ReactNode;
  onScroll?: ScrollViewProps['onScroll'];
  onScrollLayout?: ScrollViewProps['onLayout'];
  onContentSizeChange?: ScrollViewProps['onContentSizeChange'];
  /** Off while a gesture inside the page (a map being panned) must not scroll it. */
  scrollEnabled?: boolean;
  /** Pull-to-refresh. The spinner shows only for a pull, never for background polling. */
  onRefresh?: () => Promise<unknown>;
  /**
   * Paints the status-bar inset, for a page whose first band (the review signboard) runs up under
   * it. `statusBar` is the glyph colour that stays legible on that band.
   */
  inset?: { className: string; statusBar: 'light' | 'dark' };
  /** The header spans the full width, with no gutter or canvas behind it: it draws its own. */
  headerBleed?: boolean;
}>;
export function AppScreen({
  children,
  testID,
  tone,
  scrollRef,
  header,
  footer,
  onScroll,
  onScrollLayout,
  onContentSizeChange,
  scrollEnabled = true,
  onRefresh,
  inset,
  headerBleed = false,
}: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);
  const footerPad = Math.max(insets.bottom, 12);
  // The scroll view pads its bottom by the keyboard frame it last saw. One screen lives across many
  // steps, so a keyboard whose hide it missed left a keyboard-tall blank under the page. With no
  // keyboard up there is nothing to clear, so the padding is off.
  const keyboardShown = useKeyboardState((state) => state.isVisible);
  const background =
    tone === 'store-owner'
      ? 'bg-canvas-owner'
      : tone === 'shopper'
        ? 'bg-canvas-shopper'
        : 'bg-canvas';
  const gutter = width < theme.layout.wideGutterWidth ? 'px-4' : 'px-6';
  const handleScroll: ScrollViewProps['onScroll'] = (event) => {
    onScroll?.(event);
    if (header) setScrolled(event.nativeEvent.contentOffset.y > 0);
  };
  return (
    <View className={`flex-1 ${background}`} testID={testID}>
      <StatusBar style={inset?.statusBar ?? 'dark'} />
      {inset ? (
        <View className={inset.className} style={{ height: insets.top }} />
      ) : null}
      <View
        className="flex-1"
        style={{
          paddingTop: inset ? 0 : insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
      >
        {header && headerBleed ? (
          header
        ) : header ? (
          <View
            className={`items-center border-b ${background} ${scrolled ? 'border-border' : 'border-transparent'}`}
          >
            <View className={`w-full max-w-content ${gutter}`}>{header}</View>
          </View>
        ) : null}
        {/* The focused field is scrolled clear of the keyboard and of the footer riding on it. */}
        <KeyboardAwareScrollView
          ref={scrollRef as RefObject<KeyboardAwareScrollViewRef | null>}
          enabled={keyboardShown}
          bottomOffset={footerHeight + theme.space[4]}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  void onRefresh()
                    .catch(() => {})
                    .finally(() => setRefreshing(false));
                }}
                colors={[theme.color.action.owner]}
              />
            ) : undefined
          }
          scrollEnabled={scrollEnabled}
          onScroll={onScroll || header ? handleScroll : undefined}
          scrollEventThrottle={onScroll || header ? 16 : undefined}
          onLayout={onScrollLayout}
          onContentSizeChange={onContentSizeChange}
          keyboardDismissMode={
            Platform.OS === 'ios' ? 'interactive' : 'on-drag'
          }
          className="flex-1"
          contentContainerClassName="grow items-center"
          // A footer already clears the system inset below it.
          contentContainerStyle={{
            paddingBottom: footer
              ? theme.space[4]
              : Math.max(insets.bottom, 16),
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className={`w-full max-w-content grow ${gutter}`}>
            {children}
          </View>
        </KeyboardAwareScrollView>
        {footer ? (
          // Rides on the keyboard; above it the system inset padding is no longer needed.
          <KeyboardStickyView offset={{ opened: footerPad - 12 }}>
            <View
              className={`items-center border-t border-border ${background}`}
              onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
            >
              <View
                className={[
                  'w-full max-w-content py-3',
                  width < theme.layout.wideGutterWidth ? 'px-4' : 'px-6',
                ].join(' ')}
                style={{ paddingBottom: footerPad }}
              >
                {footer}
              </View>
            </View>
          </KeyboardStickyView>
        ) : null}
      </View>
    </View>
  );
}
