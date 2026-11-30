import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/theme/tokens';

export function useCompactAuth() {
  const { height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    height - insets.top - insets.bottom < theme.layout.compactHeight ||
    fontScale >= theme.layout.largeFontScale
  );
}
