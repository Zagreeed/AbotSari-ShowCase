import Constants from 'expo-constants';
import {
  Component,
  lazy,
  Suspense,
  useState,
  type PropsWithChildren,
} from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { mapConfiguration, unsupportedMapRuntime } from './map-config';
import type { DiscoveryMapProps } from './map-types';

function MapAttempt(props: DiscoveryMapProps) {
  // A fresh lazy wrapper on retry also retries a failed native module evaluation.
  const [NativeMap] = useState(() =>
    lazy(() =>
      Promise.resolve().then(
        // Native evaluation must stay behind the runtime boundary.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        () => require('./native-map') as typeof import('./native-map'),
      ),
    ),
  );
  return (
    <Suspense
      fallback={
        props.decorative ? null : (
          <ActivityIndicator accessibilityLabel="Loading map" />
        )
      }
    >
      <NativeMap {...props} />
    </Suspense>
  );
}

class NativeMapErrorBoundary extends Component<
  PropsWithChildren<{ onRetry: () => void; decorative?: boolean }>,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed && this.props.decorative) return null;
    return this.state.failed ? (
      <MapRecovery
        message="The map couldn’t load. Check your connection, then try again."
        onRetry={this.props.onRetry}
      />
    ) : (
      this.props.children
    );
  }
}

export function MapRecovery({
  message,
  onRetry,
  owner = false,
}: {
  message: string;
  onRetry?: () => void;
  /** On a Store Owner page the retry carries the owner accent. */
  owner?: boolean;
}) {
  return (
    <View
      className="flex-1 items-center justify-center gap-3 bg-map-ground px-6"
      testID="map-recovery"
    >
      <Text className="font-jakarta-semibold text-label text-ink-primary">
        {message}
      </Text>
      {onRetry && (
        <AppButton
          label="Retry map"
          variant="secondary"
          actor={owner ? 'store-owner' : 'shopper'}
          onPress={onRetry}
        />
      )}
    </View>
  );
}

export function MapBoundary(props: DiscoveryMapProps) {
  const [attempt, setAttempt] = useState(0);
  const unsupported = unsupportedMapRuntime(
    Platform.OS,
    Constants.executionEnvironment,
  );
  const owner = props.tone === 'owner';
  // A decorative map that cannot run is simply absent: the header's own ground shows instead.
  if (props.decorative && (unsupported || !mapConfiguration())) return null;
  if (unsupported) return <MapRecovery message={unsupported} owner={owner} />;
  if (!mapConfiguration())
    return (
      <MapRecovery
        message={
          props.tone === 'owner'
            ? 'The map isn’t available right now. You can still set your pin from your current location.'
            : 'The map isn’t available right now. You can still search stores and addresses.'
        }
        onRetry={() => setAttempt((value) => value + 1)}
        owner={owner}
      />
    );
  return (
    <NativeMapErrorBoundary
      key={attempt}
      decorative={props.decorative}
      onRetry={() => setAttempt((value) => value + 1)}
    >
      <Suspense
        fallback={
          props.decorative ? null : (
            <View className="flex-1 items-center justify-center bg-map-ground">
              <ActivityIndicator accessibilityLabel="Loading map" />
            </View>
          )
        }
      >
        <MapAttempt {...props} />
      </Suspense>
    </NativeMapErrorBoundary>
  );
}
