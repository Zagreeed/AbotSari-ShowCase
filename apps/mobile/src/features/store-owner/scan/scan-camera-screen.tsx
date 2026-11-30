import NetInfo from '@react-native-community/netinfo';
import { useMutation } from '@tanstack/react-query';
import { requireOptionalNativeModule } from 'expo';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Lightning, QrCode, ShieldCheck, Tag } from 'phosphor-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  Vibration,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/app-text';
import type { BookingApiError } from '@/features/booking/booking-api';
import { BackDisc } from '@/features/booking/booking-line';
import { DecorIcon, useOnline } from '@/features/booking/booking-ui';
import { useNow } from '@/features/booking/payment-ui';
import { copy } from '@/i18n/copy';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { theme } from '@/theme/tokens';
import { backTo, OwnerOnly } from '../application-ui';
import { Callout, JourneyPage, Steps } from '../booking-flow/flow-ui';
import { scanApi } from './scan-api';
import { useScanSession } from './scan-session';
import {
  Actions,
  CentredResult,
  CustodyLine,
  NoteCard,
  type Action,
  type DiscKind,
} from './scan-ui';

export type ScanMode = 'claim' | 'booking';
type Camera = typeof import('expo-camera');

/**
 * expo-camera is evaluated only once the installed APK is known to carry it. An older development
 * build cannot gain a native module from Metro, and a top-level import would take every route
 * down with it rather than just this one.
 */
function loadCamera(): Camera | null {
  if (!requireOptionalNativeModule('ExpoCamera')) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Evaluate only after checking the installed APK.
  return require('expo-camera');
}

const COPY = {
  claim: {
    title: 'Scan pickup QR',
    chip: 'Pickup QR',
    chipNote: 'Verifies one parcel',
    hint: 'Point at the shopper’s pickup QR. One QR, one parcel.',
  },
  booking: {
    title: 'Scan booking QR',
    chip: 'Booking QR',
    chipNote: 'Opens a Walk-In request',
    hint: 'Point at the shopper’s booking QR. You review it before accepting.',
  },
} as const;

type Outcome =
  | { kind: 'aiming' }
  | { kind: 'checking' }
  | { kind: 'invalid' }
  | { kind: 'limited'; until: number }
  | { kind: 'unreachable' }
  | { kind: 'failed'; message: string };

const home = () => router.dismissTo('/store-owner/home');

export function ScanCameraScreen() {
  const { mode: raw } = useLocalSearchParams<{ mode?: string }>();
  const mode: ScanMode = raw === 'booking' ? 'booking' : 'claim';
  const camera = useMemo(() => loadCamera(), []);
  return (
    <OwnerOnly>
      {camera ? (
        <Scanner camera={camera} mode={mode} />
      ) : (
        <Message
          mode={mode}
          title="Scanner unavailable"
          disc="camera"
          heading="Install the latest app to scan"
          body="The QR scanner needs a newer version of AbotSari. Update the app, then reopen it."
          primary={{
            label: 'Back to scan options',
            onPress: backTo('/store-owner/scan'),
          }}
        />
      )}
    </OwnerOnly>
  );
}

function Scanner({ camera, mode }: { camera: Camera; mode: ScanMode }) {
  const [permission, request, refresh] = camera.useCameraPermissions();
  const online = useOnline();
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'aiming' });
  const [light, setLight] = useState(false);
  const busy = useRef(false);
  const asked = useRef(false);
  const session = useScanSession();

  // Ask once on arrival; after that the owner is sent to settings, and the answer is re-read
  // whenever they come back to the app.
  useEffect(() => {
    if (
      permission &&
      !permission.granted &&
      permission.canAskAgain &&
      !asked.current
    ) {
      asked.current = true;
      void request();
    }
  }, [permission, request]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const fail = (error: unknown) => {
    const e = error as BookingApiError;
    if (e.status === 429)
      setOutcome({
        kind: 'limited',
        until: Date.now() + (e.retryAfter ?? 60) * 1000,
      });
    else if (e.status === 0) setOutcome({ kind: 'unreachable' });
    else setOutcome({ kind: 'failed', message: e.message });
  };
  const verify = useMutation({
    mutationFn: scanApi.verify,
    retry: false,
    onSuccess: (verification) => {
      if (!verification) return setOutcome({ kind: 'invalid' });
      session.keepVerification(verification);
      router.replace({
        pathname: '/store-owner/scan/claim/[verification]',
        params: { verification: verification.id },
      });
    },
    onError: fail,
  });
  const preview = useMutation({
    mutationFn: scanApi.preview,
    retry: false,
    onSuccess: (found, qr) => {
      if (!found) return setOutcome({ kind: 'invalid' });
      session.keepBookingQr(found.booking_id, qr);
      router.replace({
        pathname: '/store-owner/scan/walk-in/[booking]',
        params: { booking: found.booking_id },
      });
    },
    onError: fail,
  });

  const scanAgain = () => {
    busy.current = false;
    setOutcome({ kind: 'aiming' });
  };
  const read = ({ data }: { data: string }) => {
    // The camera reports the same code many times a second; one read is the intent.
    if (busy.current) return;
    busy.current = true;
    Vibration.vibrate(theme.motion.feedback);
    setOutcome({ kind: 'checking' });
    if (mode === 'claim') verify.mutate(data);
    else preview.mutate(data);
  };

  const custody =
    mode === 'claim' ? (
      <CustodyLine />
    ) : (
      <CustodyLine text="No booking has been accepted." />
    );

  if (outcome.kind === 'invalid')
    return (
      <Message
        mode={mode}
        title={
          mode === 'claim'
            ? 'That code can’t be verified'
            : 'Booking QR can’t be used'
        }
        disc="invalid"
        heading="Let’s try a fresh code"
        body={
          mode === 'claim'
            ? 'Ask the shopper to refresh their pickup QR and show it again.'
            : 'Ask the shopper to open their Walk-In booking and show its current booking QR.'
        }
        primary={{ label: 'Scan again', onPress: scanAgain }}
      >
        {mode === 'claim' ? (
          <Callout
            tone="ok"
            icon={ShieldCheck}
            title="No parcel has been released"
            body="Everything stays on your shelf."
          />
        ) : (
          custody
        )}
        <NoteCard
          icon={Tag}
          title="Check the code type"
          body={
            mode === 'claim'
              ? 'Use the current pickup QR for the parcel being claimed.'
              : 'A booking QR opens a pending Walk-In request at your store. For a pickup, go back and choose Scan pickup QR.'
          }
        />
      </Message>
    );
  if (outcome.kind === 'limited')
    return <Limited mode={mode} until={outcome.until} onScan={scanAgain} />;
  if (outcome.kind === 'unreachable' || (!online && outcome.kind === 'aiming'))
    return (
      <Message
        mode={mode}
        title="Reconnect to scan"
        disc="offline"
        heading={
          outcome.kind === 'unreachable'
            ? 'We couldn’t reach AbotSari'
            : 'No connection right now'
        }
        body={
          outcome.kind === 'unreachable'
            ? 'The code was not checked. Keep the parcel at your store and scan again once you are connected.'
            : 'Keep the parcel at your store. The QR and payment can only be checked online.'
        }
        primary={{
          label: 'Try again',
          onPress: () => {
            void NetInfo.refresh();
            scanAgain();
          },
        }}
      >
        {outcome.kind === 'unreachable' ? custody : null}
      </Message>
    );
  if (outcome.kind === 'failed')
    return (
      <Message
        mode={mode}
        title="Scan not checked"
        disc="blocked"
        heading="AbotSari couldn’t check this code"
        body={outcome.message}
        primary={{ label: 'Scan again', onPress: scanAgain }}
      >
        {custody}
      </Message>
    );

  if (!permission)
    return (
      <View className="flex-1 items-center justify-center bg-camera">
        <ActivityIndicator
          color={theme.color.text.onAction}
          accessibilityLabel={copy('Opening the camera')}
        />
      </View>
    );
  if (!permission.granted)
    return (
      <Message
        mode={mode}
        title="Camera access needed"
        disc="camera"
        heading="Let AbotSari see the QR"
        body="Open your phone settings and allow camera access for AbotSari."
        primary={{
          label: 'Open phone settings',
          onPress: () => void Linking.openSettings(),
        }}
        secondary={{
          label: 'Try scanning again',
          onPress: () => void request(),
        }}
      >
        <Steps
          title="How to allow it"
          items={[
            {
              title: 'Open app settings',
              body: 'Apps, then AbotSari, then Permissions.',
            },
            {
              title: 'Allow camera access',
              body: 'Then come back and scan.',
            },
          ]}
        />
      </Message>
    );

  return (
    <Viewfinder
      camera={camera}
      mode={mode}
      checking={outcome.kind === 'checking'}
      light={light}
      onLight={() => setLight((on) => !on)}
      onRead={read}
    />
  );
}

function Viewfinder({
  camera,
  mode,
  checking,
  light,
  onLight,
  onRead,
}: {
  camera: Camera;
  mode: ScanMode;
  checking: boolean;
  light: boolean;
  onLight: () => void;
  onRead: (result: { data: string }) => void;
}) {
  const insets = useSafeAreaInsets();
  const text = COPY[mode];
  const { CameraView } = camera;
  const back = backTo('/store-owner/scan');
  return (
    <View className="flex-1 bg-camera" testID="scan-camera">
      <StatusBar style="light" />
      {/* The whole preview is decoded; the frame is only where to aim. */}
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={light}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={checking ? undefined : onRead}
      />
      <View
        className="flex-1"
        style={{
          backgroundColor: theme.color.overlay.scrim,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: Math.max(insets.bottom, theme.space[6]),
        }}
      >
        <View className="min-h-prominent flex-row items-center gap-3 px-4 py-2">
          <BackDisc onPress={back} label="Back to scan options" />
          <Text
            accessibilityRole="header"
            className="min-w-0 flex-1 font-jakarta-bold text-card-title text-ink-action"
          >
            {text.title}
          </Text>
        </View>
        <View className="flex-1 items-center justify-center gap-5 px-4">
          <View className="flex-row flex-wrap items-center justify-center gap-2 rounded-pill bg-canvas py-2 pl-2 pr-4">
            <View className="h-7 w-7 items-center justify-center rounded-pill bg-action-owner">
              <DecorIcon
                icon={QrCode}
                size={theme.icon.small}
                color={theme.color.text.onAction}
              />
            </View>
            <Text className="font-jakarta-bold text-caption text-ink-primary">
              {copy('{{chip}} · {{note}}', {
                chip: text.chip,
                note: text.chipNote,
              })}
            </Text>
          </View>
          <Frame checking={checking} />
          {checking ? null : (
            <Text className="text-center font-jakarta-semibold text-ink-action type-body-shopper">
              {text.hint}
            </Text>
          )}
        </View>
        <View className="items-center px-4">
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={copy('Light')}
            accessibilityState={{ checked: light }}
            onPress={onLight}
            className="min-h-prominent min-w-40 flex-row items-center justify-center gap-2 rounded-panel bg-canvas px-6 active:opacity-80"
          >
            <DecorIcon
              icon={Lightning}
              weight={light ? 'fill' : 'regular'}
              color={theme.color.text.primary}
            />
            <Text className="text-ink-primary type-label">
              {light ? 'Light on' : 'Light'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
/** A peach line sweeping the frame while it waits for a code. None under reduced motion. */
function Laser() {
  const reduced = useReduceMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    y.value = withRepeat(
      withTiming(1, {
        duration: theme.motion.toast,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true,
    );
    return () => cancelAnimation(y);
  }, [reduced, y]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: (y.value * 2 - 1) * (theme.layout.scanFrame / 2.5) },
    ],
  }));
  if (reduced) return null;
  return (
    <Animated.View
      pointerEvents="none"
      className="absolute inset-x-4 bg-accent-peach"
      style={[{ height: theme.border.focus }, style]}
    />
  );
}

/** The aiming guide: rust corners. While the server answers it holds a "Checking" pill; no success cue before then. */
function Frame({ checking }: { checking: boolean }) {
  const size = theme.layout.scanFrame;
  const arm = theme.space[10];
  const corner = 'absolute border-action-owner';
  return (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center"
    >
      <View
        className={`${corner} left-0 top-0 rounded-tl-panel border-l-frame border-t-frame`}
        style={{ width: arm, height: arm }}
      />
      <View
        className={`${corner} right-0 top-0 rounded-tr-panel border-r-frame border-t-frame`}
        style={{ width: arm, height: arm }}
      />
      <View
        className={`${corner} bottom-0 left-0 rounded-bl-panel border-b-frame border-l-frame`}
        style={{ width: arm, height: arm }}
      />
      <View
        className={`${corner} bottom-0 right-0 rounded-br-panel border-b-frame border-r-frame`}
        style={{ width: arm, height: arm }}
      />
      {checking ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLiveRegion="polite"
          accessibilityLabel={copy('Checking with AbotSari')}
          className="flex-row items-center gap-2 rounded-pill bg-canvas px-4 py-3"
        >
          <ActivityIndicator color={theme.booking.color.scheduled} />
          <Text className="font-jakarta-bold text-caption text-ink-primary">
            Checking with AbotSari…
          </Text>
        </View>
      ) : (
        <Laser />
      )}
    </View>
  );
}
function Limited({
  mode,
  until,
  onScan,
}: {
  mode: ScanMode;
  until: number;
  onScan: () => void;
}) {
  const left = Math.max(0, Math.ceil((until - useNow(true)) / 1000));
  return (
    <Message
      mode={mode}
      title="Too many scans"
      disc="waiting"
      heading="Give it a moment"
      body={
        left > 0
          ? copy(
              'AbotSari allows 30 scans a minute. You can scan again in {{left}} seconds.',
              { left },
            )
          : 'You can scan again now.'
      }
      primary={{ label: 'Scan again', onPress: onScan, disabled: left > 0 }}
    >
      <CustodyLine text="Nothing was checked or released." />
    </Message>
  );
}

/** Every non-camera outcome: the scan-result sign, the centred result, and its ways out at the thumb. */
function Message({
  title,
  mode = 'claim',
  disc,
  heading,
  body,
  primary,
  secondary = { label: 'Back to Home', onPress: home },
  children,
}: {
  title: string;
  mode?: ScanMode;
  disc: DiscKind;
  heading: string;
  body: string;
  primary: Action;
  secondary?: Action;
  children?: ReactNode;
}) {
  return (
    <JourneyPage
      testID="scan-message"
      title={title}
      sub={mode === 'claim' ? 'Pickup scan' : 'Booking scan'}
      onBack={backTo('/store-owner/scan')}
      online
      footer={<Actions primary={primary} secondary={secondary} />}
    >
      <CentredResult disc={disc} title={heading} body={body}>
        {children}
      </CentredResult>
    </JourneyPage>
  );
}
