import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Check, Crosshair, MapPin } from 'phosphor-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { DecorIcon } from '@/features/booking/booking-ui';
import { elevation } from '@/features/discovery/discovery-ui';
import { geocode } from '@/features/discovery/geocoding';
import { foregroundLocation } from '@/features/discovery/location';
import { MapBoundary } from '@/features/discovery/map-boundary';
import type { Coordinate } from '@/features/discovery/types';
import { copy } from '@/i18n/copy';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { warn } from '@/stores/alert-store';
import { usePinPickerStore, type PinRequest } from '@/stores/pin-picker-store';
import { theme } from '@/theme/tokens';
import { OwnerOnly, OwnerPin, pinTip } from './application-ui';
import { Notice } from './my-store-ui';
import { RegSign } from './registration-kit';

const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };
const NOT_FOUND =
  'Your location could not be found. Move near a window and try again.';
/** Location refused or off: the map still works by hand, so this is a notice, not a dead end. */
const LOCATION_OFF = new Set(['denied', 'disabled']);

/**
 * `/store-owner/application/pin`: the whole screen is the map, so a drag is only ever the map's.
 * Opened by the store-details step through the pin picker store; without a request (a cold link or
 * a restored app) there is nothing to answer, so it goes back to the details.
 */
export function PinPickerScreen() {
  const request = usePinPickerStore((s) => s.request);
  if (!request) return <Redirect href="/store-owner/application/details" />;
  return (
    <OwnerOnly>
      <PinPicker request={request} />
    </OwnerOnly>
  );
}

function PinPicker({ request }: { request: PinRequest }) {
  const insets = useSafeAreaInsets();
  const reduced = useReduceMotion();
  // The camera is told where to go only on open and on "Use my current location". A pan reports
  // its centre here and nowhere else, so nothing ever pulls the map back mid-drag.
  const [center, setCenter] = useState<Coordinate>(request.start);
  const [revision, setRevision] = useState(0);
  const [current, setCurrent] = useState<Coordinate>(request.start);
  const [place, setPlace] = useState<string | null>(null);
  // Asked to locate on open: the disc shows it is already looking.
  const [locating, setLocating] = useState(!!request.locate);
  const [moving, setMoving] = useState(false);
  const [locationOff, setLocationOff] = useState(false);
  const lookup = useRef<AbortController | null>(null);

  // The pin is confirmed in words: the nearest place name, when the map provider knows one.
  function lookUp(next: Coordinate) {
    lookup.current?.abort();
    const controller = new AbortController();
    lookup.current = controller;
    geocode(next, controller.signal)
      .then((found) => {
        if (!controller.signal.aborted) setPlace(found[0]?.label ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPlace(null);
      });
  }
  function settle(next: Coordinate) {
    setMoving(false);
    setCurrent(next);
    lookUp(next);
  }

  function locate() {
    if (locating) return;
    setLocating(true);
    void findMe();
  }
  async function findMe() {
    const outcome = await foregroundLocation(new AbortController().signal);
    setLocating(false);
    if (outcome.status === 'ready') {
      setLocationOff(false);
      setCenter(outcome.coordinate);
      setRevision((r) => r + 1);
      settle(outcome.coordinate);
    } else if (LOCATION_OFF.has(outcome.status)) setLocationOff(true);
    else if (outcome.status !== 'cancelled')
      warn(copy(NOT_FOUND), { sticky: true });
  }

  useEffect(() => {
    lookUp(request.start);
    // "Use my current location" on the details step: find the phone as the map opens.
    if (request.locate) void findMe();
    return () => lookup.current?.abort();
    // Once, on open: the starting point gets its place name like any settle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function leave() {
    usePinPickerStore.getState().close();
    router.back();
  }
  function confirm() {
    request.onConfirm(current, place);
    leave();
  }

  // While the map moves the pin lifts off the spot; its shadow stays where the tip will land.
  const lift = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: withTiming(moving ? -theme.space[3] : 0, {
          duration: reduced ? 0 : theme.motion.state,
        }),
      },
    ],
  }));
  return (
    <View className="flex-1 bg-canvas">
      <StatusBar style="light" />
      <View className="bg-action-owner" style={{ height: insets.top }} />
      <RegSign
        name={copy('Pin your store')}
        sub={copy('Move the map, not the pin.')}
        onBack={leave}
      />
      <View
        className="flex-1 overflow-hidden bg-map-ownerGround"
        style={{ zIndex: 0 }}
      >
        <MapBoundary
          tone="owner"
          center={center}
          cameraRevision={revision}
          stores={[]}
          selectedId={null}
          location={null}
          padding={NO_PADDING}
          onSelect={() => {}}
          onSettle={settle}
          onMoving={() => {
            if (!moving) setMoving(true);
          }}
        />
        {/* A pin box over an equal spacer, centred: the boundary between them, the pin's tip,
            sits on the map's centre, which is the coordinate the map reports. */}
        <View
          pointerEvents="none"
          className="absolute inset-0 items-center justify-center"
        >
          <View>
            {moving ? (
              <View
                className="absolute self-center rounded-pill bg-camera opacity-30"
                style={{
                  bottom: -theme.space[1],
                  width: theme.space[5],
                  height: theme.space[2],
                }}
              />
            ) : null}
            <Animated.View style={lift}>
              <OwnerPin
                kind={request.placed ? 'placed' : 'empty'}
                width={theme.space[12] + theme.space[2]}
              />
            </Animated.View>
          </View>
          <View style={{ height: pinTip(theme.space[12] + theme.space[2]) }} />
        </View>
        <View className="absolute inset-x-4 top-10 items-center">
          {locationOff ? (
            <Notice
              tone="warning"
              title={copy('Location is off')}
              body={copy(
                'Move the map by hand, or allow location for AbotSari in Settings.',
              )}
            />
          ) : (
            <View
              accessibilityLiveRegion="polite"
              className="max-w-full flex-row items-center gap-2 rounded-pill bg-surface px-3 py-1"
              style={elevation(theme.map.shadow.card)}
            >
              <DecorIcon
                icon={MapPin}
                size={theme.icon.small}
                color={theme.color.text.ownerAccent}
              />
              <Text
                translate={false}
                className="shrink font-jakarta-bold text-ink-primary type-caption"
              >
                {place && !moving
                  ? copy('Near {{place}}', { place })
                  : copy('Move the map until the pin sits on your store.')}
              </Text>
            </View>
          )}
        </View>
        {locationOff ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy('Use my current location')}
            accessibilityState={{ busy: locating }}
            onPress={locate}
            className="absolute bottom-10 right-4 h-prominent w-prominent items-center justify-center rounded-pill bg-surface active:bg-canvas"
            style={elevation(theme.map.shadow.card)}
          >
            {locating ? (
              <ActivityIndicator color={theme.color.action.owner} />
            ) : (
              <DecorIcon
                icon={Crosshair}
                size={theme.icon.standard}
                color={theme.color.text.ownerAccent}
              />
            )}
          </Pressable>
        )}
      </View>
      <View
        className="rounded-t-sheet bg-canvas px-4 pt-4"
        style={{
          paddingBottom: Math.max(insets.bottom, theme.space[3]),
          marginTop: -theme.space[6],
          boxShadow: theme.shadow.sheet,
        }}
      >
        <View className="w-full max-w-content self-center">
          <AppButton
            label="Set pin here"
            actor="store-owner"
            icon={Check}
            disabled={moving}
            accessibilityHint={
              moving ? copy('Wait for the map to stop moving.') : undefined
            }
            onPress={confirm}
          />
        </View>
      </View>
    </View>
  );
}
