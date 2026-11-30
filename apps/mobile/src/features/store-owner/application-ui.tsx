import { Redirect, router } from 'expo-router';
import {
  ArrowLeft,
  Hourglass,
  Plus,
  Storefront,
  type IconProps,
} from 'phosphor-react-native';
import {
  useEffect,
  useId,
  useRef,
  type ComponentType,
  type PropsWithChildren,
} from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Image,
  Pressable,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
} from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Path,
  Rect,
} from 'react-native-svg';
import { Text } from '@/components/ui/app-text';
import { useSession } from '@/features/auth/session-provider';
import { Hidden } from '@/features/booking/booking-line';
import { DecorIcon, useOnline } from '@/features/booking/booking-ui';
import { OfflineNotice } from '@/features/booking/payment-ui';
import { copy } from '@/i18n/copy';
import { privateImage, useAuthToken } from '@/lib/private-image';
import { theme } from '@/theme/tokens';
import { documentLabel, type AppDocument } from './application';

/** Every owner page sends a shopper who lands on it to their own Home. */
export function OwnerOnly({ children }: PropsWithChildren) {
  const session = useSession();
  if (session.actor && session.actor !== 'store-owner')
    return <Redirect href="/shopper/home" />;
  return <>{children}</>;
}

type PinKind = 'add' | 'empty' | 'placed' | 'pending';

/** The pin artwork's grid (the storefront world's 64 × 84 drop) and its tip, the coordinate. */
const ART = { w: 64, h: 84, tip: 77, head: 30, r: 26 };
const TEAR = 'M32 77C25 66 6 52 6 30a26 26 0 1 1 52 0c0 22-19 36-26 47Z';
/** How far below its top a pin of `width` puts its tip: the box `OwnerPin` takes in layout. */
export const pinTip = (width: number = theme.map.layout.pinWidth) =>
  (width * ART.tip) / ART.w;

/** Stripes and scallops across the head, the awning that caps every store pin. */
function PinAwning({ fill, clip }: { fill: string; clip: string }) {
  const cream = theme.color.background.canvas;
  const parts = [];
  for (let x = 4, i = 0; x < 60; x += 7, i++)
    if (i % 2)
      parts.push(
        <Rect key={`s${x}`} x={x} y={0} width={7} height={15} fill={cream} />,
      );
  for (let x = 7.5, i = 0; x < 62; x += 7, i++)
    parts.push(
      <Circle
        key={`c${x}`}
        cx={x}
        cy={15}
        r={3.5}
        fill={i % 2 ? cream : fill}
      />,
    );
  return <G clipPath={`url(#${clip})`}>{parts}</G>;
}

/**
 * The owner's store pin: the storefront world's awning-capped drop. `add` and `empty` are white
 * with a plus (empty is dashed); `placed` is rust with the store, `pending` hold ink with the
 * hourglass. Its kind is always repeated in words beside it. The box ends at the tip, so a pin
 * laid over a spacer of the same height stands exactly on the point between them.
 */
export function OwnerPin({
  kind,
  width = theme.map.layout.pinWidth,
}: {
  kind: PinKind;
  width?: number;
}) {
  const clip = useId().replace(/:/g, '');
  const k = width / ART.w;
  const height = width * (ART.h / ART.w);
  const white = theme.color.surface.default;
  const rust = theme.color.action.owner;
  const blank = kind === 'add' || kind === 'empty';
  const fill = kind === 'pending' ? theme.booking.color.scheduled : rust;
  const Glyph = blank ? Plus : kind === 'pending' ? Hourglass : Storefront;
  const glyphY = blank ? ART.head : 37;
  const glyph = (blank ? 22 : 16) * k;
  return (
    <Hidden style={{ width, height: pinTip(width) }}>
      <Svg
        width={width}
        height={height}
        viewBox={`0 0 ${ART.w} ${ART.h}`}
        style={{ position: 'absolute', top: 0, left: 0 }}
      >
        <Defs>
          <ClipPath id={clip}>
            <Circle cx={32} cy={ART.head} r={ART.r - 1} />
          </ClipPath>
        </Defs>
        <Ellipse
          cx={32}
          cy={80}
          rx={blank ? 9 : 11}
          ry={blank ? 3.4 : 4.2}
          fill={theme.color.overlay.shadow}
          fillOpacity={blank ? 0.18 : 0.3}
        />
        <Path
          d={TEAR}
          fill={blank ? white : fill}
          stroke={blank ? rust : white}
          strokeWidth={kind === 'empty' ? 2.5 : kind === 'add' ? 3.5 : 3}
          strokeDasharray={kind === 'empty' ? '5 4' : undefined}
          strokeLinejoin="round"
        />
        {blank ? null : (
          <>
            <PinAwning fill={fill} clip={clip} />
            <Circle cx={32} cy={37} r={12.5} fill={white} />
          </>
        )}
      </Svg>
      <View
        className="absolute items-center justify-center"
        style={{
          left: 32 * k - glyph / 2,
          top: glyphY * k - glyph / 2,
          width: glyph,
          height: glyph,
        }}
      >
        <Glyph
          size={glyph}
          weight="bold"
          color={
            kind === 'empty'
              ? theme.color.text.ownerAccent
              : blank
                ? rust
                : fill
          }
        />
      </View>
    </Hidden>
  );
}

/** Scrolls a page to the control a problem names, unanimated, as the booking wizard does. */
export function useReveal() {
  const scrollRef = useRef<ScrollView>(null);
  const offset = useRef(0);
  const targets = useRef(new Map<string, View>());
  /** Registers the control a problem key belongs to. */
  const target = (key: string) => (node: View | null) => {
    if (node) targets.current.set(key, node);
    else targets.current.delete(key);
  };
  /** Scrolls to the control and puts TalkBack on it, so both kinds of owner land in the same place. */
  function reveal(key: string) {
    const scroll = scrollRef.current;
    const node = targets.current.get(key);
    if (!scroll || !node) return;
    const handle = findNodeHandle(node);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    scroll.getNativeScrollRef()?.measureInWindow((_x, top, _w, height) => {
      node.measureInWindow((_nx, y) => {
        if (height <= 0) return;
        scroll.scrollTo({
          y: Math.max(0, offset.current + y - top - theme.space[4]),
          animated: false,
        });
      });
    });
  }
  return {
    scrollRef,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
    target,
    reveal,
    has: (key: string) => targets.current.has(key),
  };
}

/** Shown only while offline: what this page cannot do until the connection returns. */
export function OfflineLine({ consequence }: { consequence: string }) {
  return useOnline() ? null : <OfflineNotice consequence={consequence} />;
}

export function Heading({ title, sub }: { title: string; sub?: string }) {
  // Each state is a new page to a screen reader: say which one it landed on.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(title);
  }, [title]);
  return (
    <View className="gap-1">
      <Text
        accessibilityRole="header"
        translate={false}
        className="text-ink-primary type-screen-title"
      >
        {title}
      </Text>
      {sub ? (
        <Text translate={false} className="text-ink-secondary type-body-owner">
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

/** A small explanatory line: a bold lead-in and its detail. */
export function FinePrint({
  icon,
  lead,
  children,
}: {
  icon: ComponentType<IconProps>;
  lead?: string;
  children: string;
}) {
  return (
    <View className="flex-row items-start gap-3">
      <DecorIcon
        icon={icon}
        size={theme.icon.medium}
        color={theme.color.text.secondary}
      />
      <Text
        translate={false}
        className="min-w-0 flex-1 text-ink-secondary type-caption"
      >
        {lead ? (
          <Text className="font-jakarta-bold text-ink-primary">{`${lead} `}</Text>
        ) : null}
        {children}
      </Text>
    </View>
  );
}

/** The pinned bar of a plain owner page: back and the title. */
export function WizardBar({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  return (
    <View className="gap-2 pb-3">
      <View className="min-h-prominent flex-row items-center gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy('Back')}
          onPress={onBack}
          className="min-h-target min-w-target items-center justify-center rounded-pill active:bg-surface"
        >
          <ArrowLeft
            size={theme.icon.standard}
            color={theme.color.text.primary}
          />
        </Pressable>
        <Text
          translate={false}
          className="min-w-0 flex-1 font-jakarta-bold text-section-title text-ink-primary"
        >
          {title}
        </Text>
      </View>
    </View>
  );
}

/** Back that still works when the page was opened cold (a deep link, a restored session). */
export const backTo = (fallback: Parameters<typeof router.replace>[0]) => () =>
  router.canGoBack() ? router.back() : router.replace(fallback);

/**
 * A submitted document photo, streamed through the owner's authorized endpoint with the bearer
 * token. There is no public URL for these and none is guessed.
 */
export function DocumentPhoto({
  document,
  size,
}: {
  document: AppDocument;
  /** `fill` takes its parent's whole box: the storefront window on the review card. */
  size: 'thumb' | 'tile' | 'fill';
}) {
  const bearer = useAuthToken();
  const box =
    size === 'thumb'
      ? 'h-16 w-16'
      : size === 'tile'
        ? 'h-12 w-12'
        : 'h-full w-full';
  return (
    <View
      className={`${box} items-center justify-center overflow-hidden rounded-control bg-photo-well`}
    >
      {bearer ? (
        <Image
          accessibilityIgnoresInvertColors
          accessibilityLabel={copy('Photo of your {{document}}', {
            document: documentLabel(document.document_type),
          })}
          source={privateImage(
            `/store-owner/store-application/documents/${document.id}`,
            bearer,
          )}
          resizeMode="cover"
          className="h-full w-full"
        />
      ) : null}
    </View>
  );
}
