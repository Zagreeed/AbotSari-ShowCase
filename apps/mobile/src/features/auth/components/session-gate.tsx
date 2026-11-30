import { ActivityIndicator, View } from 'react-native';
import { AppScreen } from '@/components/ui/app-screen';
import { AppButton } from '@/components/ui/app-button';
import { InlineNotice } from '@/components/ui/inline-notice';
import { BrandLogo } from './auth-sign';
import { useSession } from '../session-provider';
import { theme } from '@/theme/tokens';
export function SessionGate() {
  const session = useSession();
  return (
    <AppScreen>
      <View className="flex-1 items-center justify-center gap-6 py-12">
        <BrandLogo />
        {session.phase === 'restoring' ? (
          <ActivityIndicator
            accessibilityLabel="Restoring your session"
            color={theme.color.action.shopper}
          />
        ) : (
          <>
            <InlineNotice
              tone="warning"
              message={session.notice ?? 'Your session could not be restored.'}
            />
            <AppButton label="Retry" onPress={() => void session.restore()} />
            <AppButton
              label="Sign out"
              variant="secondary"
              onPress={() => void session.logout()}
            />
          </>
        )}
      </View>
    </AppScreen>
  );
}
