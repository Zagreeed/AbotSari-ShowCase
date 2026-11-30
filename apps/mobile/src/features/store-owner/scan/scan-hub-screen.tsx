import { router } from 'expo-router';
import {
  Package,
  QrCode,
  ShieldCheck,
  Storefront,
} from 'phosphor-react-native';
import { View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { DecorIcon } from '@/features/booking/booking-ui';
import { theme } from '@/theme/tokens';
import { OwnerOnly } from '../application-ui';
import { useOwnerNavClearance } from '../owner-nav';
import { Brand } from '../owner-home-screen';
import { NoteCard } from './scan-ui';

export const openScanner = (mode: 'claim' | 'booking') =>
  router.push({ pathname: '/store-owner/scan/camera', params: { mode } });

/**
 * The Scan tab: which QR is the shopper holding? It is a page of its own rather than the camera,
 * because the two codes start two different jobs. There is no bell: Alerts is not built, and a
 * bell that only says so is a dead control on a page about acting.
 */
export function ScanHubScreen() {
  const clearance = useOwnerNavClearance();
  return (
    <OwnerOnly>
      <AppScreen
        testID="scan-hub"
        header={
          <View className="min-h-prominent flex-row items-center">
            <Brand />
          </View>
        }
      >
        <View className="gap-4 py-2">
          <View className="gap-1">
            <Text
              accessibilityRole="header"
              className="text-ink-primary type-auth-title"
            >
              A good handover starts here.
            </Text>
            <Text className="text-ink-secondary type-caption">
              Choose the QR the shopper is showing.
            </Text>
          </View>
          <View className="gap-3 rounded-panel bg-tint-owner p-4">
            <View className="flex-row items-center gap-3">
              <View className="h-12 w-12 items-center justify-center rounded-pill bg-surface">
                <DecorIcon
                  icon={Package}
                  color={theme.color.text.ownerAccent}
                />
              </View>
              <Text className="min-w-0 flex-1 font-jakarta-extrabold text-section-title text-ink-primary">
                Release a parcel
              </Text>
            </View>
            <Text className="text-ink-on-owner-tint type-body-owner">
              Verify the shopper’s pickup QR before handing it over.
            </Text>
            <AppButton
              label="Scan pickup QR"
              actor="store-owner"
              icon={QrCode}
              arrow
              onPress={() => openScanner('claim')}
            />
          </View>
          <View className="gap-3 rounded-panel border border-border bg-surface p-4">
            <View className="flex-row items-center gap-3">
              <View className="h-12 w-12 items-center justify-center rounded-pill bg-tint-owner">
                <DecorIcon
                  icon={Storefront}
                  color={theme.color.text.ownerAccent}
                />
              </View>
              <Text className="min-w-0 flex-1 font-jakarta-extrabold text-section-title text-ink-primary">
                Take a Walk-In booking
              </Text>
            </View>
            <Text className="text-ink-secondary type-body-owner">
              Open a new request, then review its details and payment.
            </Text>
            <AppButton
              label="Scan booking QR"
              actor="store-owner"
              icon={QrCode}
              variant="secondary"
              onPress={() => openScanner('booking')}
            />
          </View>
          <NoteCard
            icon={ShieldCheck}
            title="One scan. One parcel."
            body="Every pickup is checked against the current booking and payment status."
          />
        </View>
        <View style={{ height: clearance }} />
      </AppScreen>
    </OwnerOnly>
  );
}
