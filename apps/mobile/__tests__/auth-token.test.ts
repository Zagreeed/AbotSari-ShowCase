import * as SecureStore from 'expo-secure-store';

import {
  authTokenStorageKey,
  clearAuthToken,
  getAuthToken,
  setAuthToken,
} from '@/lib/auth-token';

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 1,
  deleteItemAsync: jest.fn(),
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

describe('Sanctum token storage', () => {
  it('reads, writes, and clears only through SecureStore', async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue('secret-token');

    await expect(getAuthToken()).resolves.toBe('secret-token');
    await setAuthToken('new-token');
    await clearAuthToken();

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      authTokenStorageKey,
      'new-token',
      {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
      },
    );
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(
      authTokenStorageKey,
    );
  });
});
