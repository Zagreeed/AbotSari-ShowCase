import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { type PropsWithChildren, useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nextProvider } from 'react-i18next';

import { AlertToast } from '@/components/ui/alert-toast';
import { DecisionSheet } from '@/components/ui/decision-sheet';
import { SessionProvider } from '@/features/auth/session-provider';

import { i18n } from '@/i18n';
import {
  createQueryClient,
  setupRuntimeQueryManagers,
} from '@/lib/query-client';

type AppProvidersProps = PropsWithChildren<{ queryClient?: QueryClient }>;

export function AppProviders({
  children,
  queryClient: suppliedClient,
}: AppProvidersProps) {
  const [queryClient] = useState(() => suppliedClient ?? createQueryClient());

  useEffect(() => setupRuntimeQueryManagers(), []);

  return (
    <GestureHandlerRootView className="flex-1">
      <SafeAreaProvider>
        <KeyboardProvider>
          <I18nextProvider i18n={i18n}>
            <QueryClientProvider client={queryClient}>
              <SessionProvider>{children}</SessionProvider>
              <AlertToast />
              <DecisionSheet />
            </QueryClientProvider>
          </I18nextProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
