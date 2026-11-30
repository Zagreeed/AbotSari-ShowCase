// This module must only be loaded through MapBoundary after runtime/config checks.
import {
  Map,
  Camera,
  Marker,
  type CameraRef,
  type StyleSpecification,
} from '@maplibre/maplibre-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { dotOffset, LocationDot, pinOffset, StoreMarker } from './store-marker';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { theme } from '@/theme/tokens';
import { copy } from '@/i18n/copy';
import { mapConfiguration } from './map-config';
import type { DiscoveryMapProps } from './map-types';
import type { Coordinate } from './types';
import { distanceKm, validCoordinate } from './discovery-state';
import { subscribeToGlyphFailures } from './map-resource-recovery';

function subduedStyle(
  style: StyleSpecification,
  tone?: 'owner',
): StyleSpecification {
  // Preserve source URLs, attribution, labels and road hierarchy from streets-v4.
  return {
    ...style,
    layers: style.layers.map((layer) => {
      const id = layer.id.toLowerCase();
      if (layer.type === 'background')
        return {
          ...layer,
          paint: {
            ...layer.paint,
            'background-color':
              tone === 'owner'
                ? theme.map.color.ownerGround
                : theme.map.color.ground,
          },
        };
      if (tone === 'owner' && layer.type === 'line' && /casing/.test(id))
        return {
          ...layer,
          paint: { ...layer.paint, 'line-color': theme.map.color.ownerCasing },
        };
      if (
        layer.type === 'fill' &&
        /water|park|landcover|landuse|building/.test(id)
      ) {
        const color = /water/.test(id)
          ? theme.map.color.water
          : /building/.test(id)
            ? theme.map.color.building
            : theme.map.color.park;
        return { ...layer, paint: { ...layer.paint, 'fill-color': color } };
      }
      return layer;
    }),
  };
}

export default function NativeMap(props: DiscoveryMapProps) {
  const camera = useRef<CameraRef>(null);
  const reducedMotion = useReducedMotion();
  const zoom = useSharedValue(15.5);
  const [style, setStyle] = useState<StyleSpecification>();
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const attemptRef = useRef(0);
  const [labels, setLabels] = useState<'ready' | 'retrying' | 'failed'>(
    'ready',
  );
  const glyphRetries = useRef(0);
  const glyphRetryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const reloadMap = useCallback(() => {
    attemptRef.current += 1;
    // Do not mount the replacement native map with the previous attempt's style.
    setStyle(undefined);
    setLoaded(false);
    setFailed(false);
    setAttempt(attemptRef.current);
  }, []);
  useEffect(() => {
    const unsubscribe = subscribeToGlyphFailures(() => {
      if (glyphRetries.current >= 1) {
        setLabels('failed');
      } else if (glyphRetryTimer.current === undefined) {
        setLabels('retrying');
        glyphRetryTimer.current = setTimeout(() => {
          glyphRetryTimer.current = undefined;
          glyphRetries.current += 1;
          reloadMap();
        }, 1000);
      }
    });
    return () => {
      unsubscribe();
      clearTimeout(glyphRetryTimer.current);
      glyphRetryTimer.current = undefined;
    };
  }, [reloadMap]);
  const retryMap = () => {
    clearTimeout(glyphRetryTimer.current);
    glyphRetryTimer.current = undefined;
    glyphRetries.current = 0;
    setLabels('ready');
    reloadMap();
  };
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      if (attemptRef.current === attempt) setFailed(true);
    }, 15000);
    void fetch(mapConfiguration()!.styleUrl, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Map unavailable');
        const data = (await response.json()) as StyleSpecification;
        if (!controller.signal.aborted && attemptRef.current === attempt)
          setStyle(subduedStyle(data, props.tone));
      })
      .catch(() => {
        if (!controller.signal.aborted && attemptRef.current === attempt)
          setFailed(true);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt, props.tone]);
  useEffect(() => {
    if (!style || loaded || failed) return;
    const timer = setTimeout(() => {
      if (attemptRef.current === attempt) setFailed(true);
    }, 20000);
    return () => clearTimeout(timer);
  }, [style, loaded, failed, attempt]);
  const { center, cameraRevision, padding } = props;
  // Compared by value: callers rebuild these arrays and objects on every render, and each
  // needless move cancelled tile requests and threw away the user's zoom.
  const [lng, lat] = center;
  const { top, bottom, left, right } = padding;
  const inset = `${top},${bottom},${left},${right}`;
  const shown = useRef({ center, inset, revision: Number.NaN });
  useEffect(() => {
    if (!loaded) return;
    const target: Coordinate = [lng, lat];
    const last = shown.current;
    const revised = last.revision !== cameraRevision;
    const moved = distanceKm(last.center, target) > 0.001;
    // The map already shows this point, usually because the user just panned there.
    if (!revised && !moved && last.inset === inset) return;
    // Easing across provinces streams every tile on the way; a long move jumps instead.
    const far = distanceKm(last.center, target) > 50;
    shown.current = { center: target, inset, revision: cameraRevision };
    camera.current?.easeTo({
      center: target,
      // Only a fresh view or an explicit recentre resets the zoom; otherwise the user's pinch stays.
      ...(revised && { zoom: 15.5 }),
      padding: { top, bottom, left, right },
      duration: reducedMotion || far ? 0 : theme.motion.sheet,
    });
  }, [
    lng,
    lat,
    cameraRevision,
    inset,
    top,
    bottom,
    left,
    right,
    loaded,
    reducedMotion,
  ]);

  return (
    <View style={StyleSheet.absoluteFill}>
      {style && (
        <Map
          key={attempt}
          style={StyleSheet.absoluteFill}
          mapStyle={style}
          androidView="texture"
          logo={false}
          attribution={false}
          compass={false}
          onDidFinishLoadingMap={() => {
            if (attemptRef.current !== attempt) return;
            setLoaded(true);
            setFailed(false);
            if (glyphRetryTimer.current === undefined)
              setLabels((status) => (status === 'failed' ? status : 'ready'));
          }}
          onDidFailLoadingMap={() => {
            if (attemptRef.current === attempt) setFailed(true);
          }}
          onRegionIsChanging={(event) => {
            zoom.value = event.nativeEvent.zoom;
            if (event.nativeEvent.userInteraction) props.onMoving?.();
          }}
          onRegionDidChange={(event) => {
            if (attemptRef.current !== attempt) return;
            const region = event.nativeEvent;
            zoom.value = region.zoom;
            if (region.userInteraction && validCoordinate(region.center)) {
              // The camera is already here; the settle must not move it back or reset the zoom.
              shown.current = { ...shown.current, center: region.center };
              props.onSettle(region.center);
            }
          }}
        >
          <Camera
            ref={camera}
            initialViewState={{ center, zoom: 15.5, padding }}
          />
          {/* The dot lies flat and is drawn first, so every pin stands above it. */}
          {props.location && (
            <Marker
              id="your-location"
              lngLat={props.location}
              offset={dotOffset}
              accessibilityLabel={copy('Your location')}
            >
              <LocationDot />
            </Marker>
          )}
          {props.stores.map((store) => (
            <Marker
              key={store.id}
              id={store.id}
              lngLat={store.coordinate}
              anchor="bottom"
              offset={pinOffset(props.selectedId === store.id)}
              onPress={(event) => {
                event.stopPropagation();
                props.onSelect(store.id);
              }}
              accessibilityRole="button"
              accessibilityLabel={copy('Select {{name}}, {{status}}', {
                name: store.shortName,
                status: store.availability,
              })}
            >
              <StoreMarker
                id={store.id}
                name={store.shortName}
                availability={store.availability}
                selected={props.selectedId === store.id}
                zoom={zoom}
              />
            </Marker>
          ))}
        </Map>
      )}
      {/* A decorative header has no status card: until it draws, the ground beneath shows. */}
      {!props.decorative && (!loaded || failed || labels !== 'ready') && (
        <View
          className="absolute inset-x-4 items-center gap-2 rounded-card bg-surface p-3"
          style={{ top: padding.top }}
        >
          {failed || labels === 'failed' ? (
            <>
              <Text
                accessibilityLiveRegion="polite"
                className="font-jakarta text-caption text-ink-primary"
              >
                {labels === 'failed'
                  ? 'Some map labels could not download. Check your connection and retry.'
                  : 'The map could not load. Check your connection and retry.'}
              </Text>
              <AppButton
                label="Retry map"
                actor={props.tone === 'owner' ? 'store-owner' : 'shopper'}
                onPress={retryMap}
                variant="secondary"
              />
            </>
          ) : (
            <>
              <ActivityIndicator
                accessibilityLabel={copy('Loading map')}
                color={
                  props.tone === 'owner'
                    ? theme.color.action.owner
                    : theme.map.color.teal
                }
              />
              {labels === 'retrying' ? (
                <Text
                  accessibilityLiveRegion="polite"
                  className="font-jakarta text-caption text-ink-primary"
                >
                  Map labels were interrupted. Retrying…
                </Text>
              ) : null}
            </>
          )}
        </View>
      )}
    </View>
  );
}
