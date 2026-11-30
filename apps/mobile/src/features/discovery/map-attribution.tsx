import { Alert, Linking, Pressable, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Text } from '@/components/ui/app-text';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import logo from '../../../assets/discovery/maptiler-logo';
import { elevation } from './discovery-ui';

/** MapTiler's attribution logo has a fixed aspect ratio; these are its dimensions, not design tokens. */
const logoSize = { width: 67, height: 20 };

function open(url: string) {
  // A link that will not open is a browser or connection problem, not a missing feature.
  void Linking.openURL(url).catch(() =>
    Alert.alert(
      copy('Attribution link'),
      copy(
        'This link could not be opened. Check your connection and try again.',
      ),
    ),
  );
}
/**
 * One frosted pill in the same glass as the nearby panel, so the required credits sit in the
 * map's own palette instead of on a bright white plate. The plate is only 24pt tall; each link
 * keeps its 48pt touch region around it.
 */
export function MapAttribution() {
  return (
    <View className="max-w-full flex-row flex-wrap items-center gap-x-2 self-start px-3">
      <View
        pointerEvents="none"
        className="absolute inset-x-0 bottom-3 top-3 rounded-pill border border-map-border"
        style={{
          backgroundColor: theme.map.color.glass,
          ...elevation(theme.map.shadow.card),
        }}
      />
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="MapTiler website"
        onPress={() => open('https://www.maptiler.com')}
        className="min-h-target min-w-target justify-center py-3 active:opacity-70"
      >
        <SvgXml xml={logo} width={logoSize.width} height={logoSize.height} />
      </Pressable>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="MapTiler attribution"
        onPress={() => open('https://www.maptiler.com/copyright/')}
        className="min-h-target justify-center py-3 active:opacity-70"
      >
        <Text className="text-map-label type-metadata">© MapTiler</Text>
      </Pressable>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="OpenStreetMap attribution"
        onPress={() => open('https://www.openstreetmap.org/copyright')}
        className="min-h-target justify-center py-3 active:opacity-70"
      >
        <Text className="text-map-label type-metadata">© OpenStreetMap</Text>
      </Pressable>
    </View>
  );
}
