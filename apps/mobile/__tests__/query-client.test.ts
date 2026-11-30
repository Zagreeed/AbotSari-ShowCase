import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';

import {
  createQueryClient,
  MAX_QUERY_RETRIES,
  setupRuntimeQueryManagers,
  shouldRetryQuery,
} from '@/lib/query-client';

describe('Query behavior', () => {
  it('bounds query retries and disables automatic mutation retries', () => {
    expect(shouldRetryQuery(0)).toBe(true);
    expect(shouldRetryQuery(MAX_QUERY_RETRIES)).toBe(false);
    expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(
      false,
    );
  });

  it('maps NetInfo reachability to TanStack Query connectivity', () => {
    const cleanup = setupRuntimeQueryManagers();
    const listener = jest
      .mocked(NetInfo.addEventListener)
      .mock.calls.at(-1)?.[0];

    listener?.({ isConnected: false, isInternetReachable: false } as never);
    expect(onlineManager.isOnline()).toBe(false);

    listener?.({ isConnected: true, isInternetReachable: true } as never);
    expect(onlineManager.isOnline()).toBe(true);
    cleanup();
  });
});
