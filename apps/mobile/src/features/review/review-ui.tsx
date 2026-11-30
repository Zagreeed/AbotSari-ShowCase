import type { ComponentType, ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import {
  ArrowLeft,
  PushPin,
  Star,
  type IconProps,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { Valance } from '@/components/ui/valance';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import type { Booking, Rating } from '@/features/booking/booking-api';

/** The words are client copy; the server stores only the number. */
export const VERDICTS = ['', 'Poor', 'Fair', 'Okay', 'Good', 'Excellent'];
/** Mirrors `commercial.ratings.comment_maximum`; the server re-checks it. */
export const COMMENT_MAX = 1000;
/**
 * Mirrors `commercial.ratings.edit_days`, for the line shown before anything is posted. Once a
 * review exists, its own `editable_until` from the server is the only deadline the app shows.
 */
export const EDIT_DAYS = 7;

const manila = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', ...options });
/** "Oct 13, 2:10 PM", Philippine time. Intl, not toLocaleString, which Hermes cannot format. */
export const shortTime = (iso: string | null | undefined) =>
  iso
    ? manila({
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(iso))
    : '';
export const shortDate = (iso: string | null | undefined) =>
  iso ? manila({ month: 'short', day: 'numeric' }).format(new Date(iso)) : '';

/** The window is closed once the server's `editable_until` has passed. */
export const editable = (rating: Rating) =>
  Date.parse(rating.editable_until) > Date.now();

/** A sign drawn inside the scroll runs edge to edge, out past the screen's gutter. */
function useBleed() {
  const { width } = useWindowDimensions();
  return width < theme.layout.wideGutterWidth ? '-mx-4' : '-mx-6';
}

function BackDisc({
  onPress,
  on,
}: {
  onPress: () => void;
  on: 'sign' | 'blank';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy('Back')}
      onPress={onPress}
      className={`min-h-target min-w-target items-center justify-center rounded-pill active:opacity-80 ${on === 'sign' ? 'bg-canvas' : 'bg-surface'}`}
    >
      <ArrowLeft
        size={theme.icon.standard}
        color={theme.color.action.shopper}
      />
    </Pressable>
  );
}

export const storeArea = (store: Booking['store']) =>
  [store?.barangay, store?.city].filter(Boolean).join(', ');

/**
 * The store's painted sign. `tall` heads a page and scrolls with it; `compact` is the form's
 * pinned strip once a star is chosen; `blank` and `skeleton` stand in when there is no store yet.
 */
export function Signboard({
  variant,
  title,
  booking,
  onBack,
}: {
  variant: 'tall' | 'compact' | 'blank' | 'skeleton';
  title: string;
  booking: Booking | undefined;
  onBack: () => void;
}) {
  const bleed = useBleed();
  const ref = copy('Booking #{{id}}', { id: booking?.id ?? '' });
  const name = booking?.store?.name ?? copy('Assigned store');
  const sub = copy('Sari-sari store · {{area}}', {
    area: storeArea(booking?.store),
  });
  if (variant === 'compact')
    return (
      <View>
        <View className="flex-row items-center gap-3 bg-action-shopper px-4 pb-3 pt-1">
          <BackDisc onPress={onBack} on="sign" />
          <View className="min-w-0 flex-1">
            <Text
              accessibilityRole="header"
              translate={false}
              className="font-jakarta-extrabold text-section-title text-canvas"
            >
              {name}
            </Text>
            <Text
              translate={false}
              className="text-accent-peach type-metadata"
            >{`${copy(title)} · #${booking?.id ?? ''}`}</Text>
          </View>
        </View>
        <Valance />
      </View>
    );
  const blank = variant !== 'tall';
  const surface =
    variant === 'tall'
      ? 'bg-action-shopper'
      : variant === 'blank'
        ? 'bg-photo-well'
        : 'bg-disabled-surface';
  return (
    <View
      className={bleed}
      accessibilityState={{ busy: variant === 'skeleton' }}
    >
      <View className={`gap-3 px-4 pb-4 pt-1 ${surface}`}>
        <View className="min-h-target flex-row items-center gap-3">
          <BackDisc onPress={onBack} on={blank ? 'blank' : 'sign'} />
          {variant === 'skeleton' ? (
            <View className="h-4 w-1/3 rounded-control bg-border-progress-idle" />
          ) : (
            <View className="min-w-0 flex-1">
              <Text
                className={`font-jakarta-semibold text-body-shopper ${blank ? 'text-ink-primary' : 'text-canvas'}`}
              >
                {title}
              </Text>
              <Text
                translate={false}
                className={`type-metadata ${blank ? 'text-ink-secondary' : 'text-accent-peach'}`}
              >
                {ref}
              </Text>
            </View>
          )}
        </View>
        <View
          style={{ minHeight: theme.target.minimum * 2 }}
          className={`justify-center gap-2 rounded-card border p-4 ${blank ? 'border-border-progress-idle' : 'border-sign-frame'}`}
        >
          {variant === 'tall' ? (
            <>
              <Text
                accessibilityRole="header"
                translate={false}
                className="font-jakarta-extrabold text-display text-canvas"
              >
                {name}
              </Text>
              <Text
                translate={false}
                className="font-jakarta-semibold text-caption text-accent-peach"
              >
                {sub}
              </Text>
            </>
          ) : variant === 'skeleton' ? (
            <>
              <View className="h-8 w-3/4 rounded-control bg-border-progress-idle" />
              <View className="h-4 w-1/2 rounded-control bg-border-progress-idle" />
            </>
          ) : null}
        </View>
      </View>
      <Valance
        className={
          variant === 'tall'
            ? 'bg-action-shopper'
            : variant === 'blank'
              ? 'bg-photo-well'
              : 'bg-disabled-surface'
        }
      />
    </View>
  );
}

/** A star that is on carries an amber fill under a hold-ink outline: the outline is the 3:1 shape. */
export function StarGlyph({ on, size }: { on: boolean; size: number }) {
  if (!on) return <Star size={size} color={theme.color.text.secondary} />;
  return (
    <View>
      <Star size={size} weight="fill" color={theme.color.accent.amber} />
      <View className="absolute inset-0">
        <Star size={size} color={theme.booking.color.scheduled} />
      </View>
    </View>
  );
}

/**
 * Five radio stars. Each is a 56pt (or 48pt mini) target; the glyph fills it less a ring.
 * The score is local until it is posted.
 */
export function StarRow({
  score,
  onChange,
  mini = false,
  disabled = false,
}: {
  score: number;
  onChange: (score: number) => void;
  mini?: boolean;
  disabled?: boolean;
}) {
  const target = mini ? theme.target.minimum : theme.target.prominent;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={copy('Star rating')}
      className="flex-row justify-between"
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          accessibilityRole="radio"
          accessibilityLabel={copy('{{n}} of 5 stars, {{word}}', {
            n,
            word: copy(VERDICTS[n] ?? ''),
          })}
          accessibilityState={{ checked: n === score, disabled }}
          disabled={disabled}
          onPress={() => onChange(n)}
          testID={`star-${n}`}
          className="items-center justify-center rounded-pill active:bg-selected-surface"
          style={{ width: target, height: target }}
        >
          <StarGlyph on={n <= score} size={target - theme.space[3]} />
        </Pressable>
      ))}
    </View>
  );
}

export function ReadStars({ score }: { score: number }) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={copy('{{n}} out of 5 stars', { n: score })}
      className="flex-row gap-1"
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <StarGlyph key={n} on={n <= score} size={theme.icon.medium} />
      ))}
    </View>
  );
}

function Pin({ color }: { color?: string }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute inset-x-0 -top-5 items-center"
    >
      {color ? (
        <PushPin size={theme.icon.large} weight="fill" color={color} />
      ) : (
        <View>
          <PushPin
            size={theme.icon.large}
            weight="fill"
            color={theme.color.accent.amber}
          />
          <View className="absolute inset-0">
            <PushPin
              size={theme.icon.large}
              color={theme.booking.color.scheduled}
            />
          </View>
        </View>
      )}
    </View>
  );
}

const noteStyle = {
  boxShadow: theme.shadow.pinnedNote,
  transform: [{ rotate: '-0.6deg' }],
};

/** The review as a note pinned to the sign: stars, word, text, who wrote it and when. */
export function PinnedNote({
  rating,
  final = false,
  inline = false,
}: {
  /** A public review has no shopper name; the note then leaves the name out. */
  rating: Pick<Rating, 'score' | 'comment' | 'created_at' | 'updated_at'> & {
    shopper?: Rating['shopper'];
  };
  final?: boolean;
  /** A shopper's review shown on its own (My store), not pinned over a sign. */
  inline?: boolean;
}) {
  const edited = rating.updated_at !== rating.created_at;
  const who = rating.shopper
    ? `${rating.shopper.first_name} ${rating.shopper.last_initial}`
    : '';
  return (
    <View
      accessible
      accessibilityLabel={inline ? undefined : copy('Your review')}
      className={`z-10 gap-3 rounded-card bg-surface px-4 pb-4 pt-6 ${inline ? '' : 'mx-2 -mt-10'}`}
      style={noteStyle}
    >
      <Pin />
      {final ? (
        <View className="absolute right-3 top-4 rotate-6 rounded-control border-2 border-ink-secondary px-2">
          <Text className="font-jakarta-bold uppercase text-ink-secondary type-metadata">
            Final
          </Text>
        </View>
      ) : null}
      <View className="flex-row flex-wrap items-center gap-2">
        <ReadStars score={rating.score} />
        <Text className="font-jakarta-bold text-body-shopper text-ink-primary">
          {VERDICTS[rating.score] ?? ''}
        </Text>
      </View>
      {rating.comment ? (
        <Text
          translate={false}
          className="text-ink-primary type-body-shopper"
        >{`“${rating.comment}”`}</Text>
      ) : (
        <Text className="text-ink-secondary type-body-shopper">
          No written review
        </Text>
      )}
      <View className="flex-row flex-wrap justify-between gap-2 border-t border-border pt-3">
        {who ? (
          <Text translate={false} className="text-ink-secondary type-caption">
            {copy('From {{name}}', { name: who })}
          </Text>
        ) : null}
        <Text translate={false} className="text-ink-secondary type-caption">
          {edited
            ? copy('Edited {{date}}', { date: shortDate(rating.updated_at) })
            : copy('Posted {{date}}', { date: shortDate(rating.created_at) })}
        </Text>
      </View>
    </View>
  );
}

const DISC = {
  ok: 'bg-success-surface',
  warn: 'bg-warning-surface',
  danger: 'bg-danger-surface',
};

/** A message pinned to the sign in place of a review: why there is no form here. */
export function MessageNote({
  tone,
  icon: Icon,
  iconColor,
  pinColor,
  title,
  body,
}: {
  tone: keyof typeof DISC;
  icon: ComponentType<IconProps>;
  iconColor: string;
  pinColor: string;
  title: string;
  body: string;
}) {
  return (
    <View
      accessibilityRole="alert"
      className="z-10 mx-2 -mt-10 items-start gap-2 rounded-card bg-surface px-4 pb-4 pt-6"
      style={noteStyle}
    >
      <Pin color={pinColor} />
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className={`h-12 w-12 items-center justify-center rounded-pill ${DISC[tone]}`}
      >
        <Icon size={theme.icon.standard} color={iconColor} />
      </View>
      <Text className="text-ink-primary type-section-title">{title}</Text>
      <Text translate={false} className="text-ink-secondary type-body-shopper">
        {body}
      </Text>
    </View>
  );
}

/** One line of quiet fact: an icon and a sentence. */
export function MetaLine({
  icon: Icon,
  children,
}: {
  icon: ComponentType<IconProps>;
  children: ReactNode;
}) {
  return (
    <View className="flex-row items-start gap-2">
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Icon size={theme.icon.medium} color={theme.color.text.secondary} />
      </View>
      <Text
        translate={false}
        className="flex-1 text-ink-secondary type-caption"
      >
        {children}
      </Text>
    </View>
  );
}

/**
 * The booking page's way into a review, once the booking is completed. Unrated, a star opens the
 * form already holding that score; rated, it shows the stored review and opens it.
 */
export function RatePrompt({ booking }: { booking: Booking }) {
  const open = (score?: number) =>
    router.push({
      pathname: '/shopper/review/[booking]',
      params: score ? { booking: booking.id, score } : { booking: booking.id },
    });
  const rating = booking.rating;
  return (
    <View
      testID="rate-prompt"
      className="overflow-hidden rounded-panel bg-surface"
    >
      <View className="gap-1 bg-action-shopper p-4">
        <Text
          translate={false}
          className="font-jakarta-extrabold text-auth-title text-canvas"
        >
          {booking.store?.name ?? copy('Assigned store')}
        </Text>
        <Text
          translate={false}
          className="font-jakarta-semibold text-caption text-accent-peach"
        >
          {copy('Sari-sari store · {{area}}', {
            area: storeArea(booking.store),
          })}
        </Text>
      </View>
      <Valance />
      <View className="gap-3 px-4 pb-4 pt-3">
        {rating ? (
          <>
            <Text
              accessibilityRole="header"
              className="text-ink-primary type-section-title"
            >
              Your review
            </Text>
            <View className="flex-row flex-wrap items-center gap-2">
              <ReadStars score={rating.score} />
              <Text className="font-jakarta-bold text-body-shopper text-ink-primary">
                {VERDICTS[rating.score] ?? ''}
              </Text>
            </View>
            <AppButton
              label="See your review"
              variant="secondary"
              onPress={() => open()}
            />
          </>
        ) : (
          <>
            <View className="gap-1">
              <Text
                accessibilityRole="header"
                className="text-ink-primary type-section-title"
              >
                How was your pickup?
              </Text>
              <Text className="text-ink-secondary type-caption">
                Tap a star to start your review.
              </Text>
            </View>
            <StarRow score={0} mini onChange={open} />
          </>
        )}
      </View>
    </View>
  );
}
