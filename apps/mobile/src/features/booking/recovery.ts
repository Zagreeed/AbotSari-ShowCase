import * as SecureStore from 'expo-secure-store';
import { bookingApi, BookingApiError } from './booking-api';
export type Operation = {
  scope: 'booking.create' | 'payment.booking.submit' | 'booking.cancel';
  key: string;
  bookingId?: number;
};
const pending = new Map<
  number,
  { operation: Operation; replay: () => Promise<unknown> }
>();
const busy = new Set<number>();
const storageKey = (account: number) => `booking.operation.${account}`;
export const clearInMemoryOperations = () => {
  pending.clear();
};
export async function readOperation(
  account: number,
): Promise<Operation | null> {
  const saved = await SecureStore.getItemAsync(storageKey(account));
  if (!saved) return null;
  const parsed = JSON.parse(saved) as Operation;
  if (
    !['booking.create', 'payment.booking.submit', 'booking.cancel'].includes(
      parsed.scope,
    ) ||
    !/^[A-Za-z0-9._:-]{1,150}$/.test(parsed.key)
  )
    throw new Error(
      'We couldn’t read your last request on this phone. Check your bookings before you send another.',
    );
  return parsed;
}
/** True while this session is still sending an operation, which then owns its own outcome. */
export const inFlight = (account: number) => busy.has(account);
export async function resolveOperation(account: number) {
  // Recovery is for results nobody is waiting on. Resolving the request the screen is still
  // sending raced its own success and navigated a second time, without the confirmation.
  if (busy.has(account)) return null;
  const saved = await readOperation(account);
  if (!saved) return null;
  const result = await bookingApi.operation(saved.scope, saved.key);
  // The live request may have finished during the lookup; it already handled its own result.
  const current = await readOperation(account);
  if (busy.has(account) || current?.key !== saved.key) return null;
  if (
    (result.status === 'completed' || result.status === 'closed') &&
    !busy.has(account)
  ) {
    busy.add(account);
    try {
      // A slow lookup for an older operation must never erase a newer recovery identity.
      const current = await readOperation(account);
      if (current?.key === saved.key && current.scope === saved.scope) {
        await SecureStore.deleteItemAsync(storageKey(account));
        pending.delete(account);
      }
    } finally {
      busy.delete(account);
    }
  }
  return result;
}
export async function closeOperation(account: number) {
  if (busy.has(account))
    throw new Error('Wait for the current request to finish.');
  busy.add(account);
  try {
    const saved = await readOperation(account);
    if (!saved) return null;
    const result = await bookingApi.closeOperation(saved.scope, saved.key);
    if (result.status === 'closed' || result.status === 'completed') {
      await SecureStore.deleteItemAsync(storageKey(account));
      pending.delete(account);
    }
    return result;
  } finally {
    busy.delete(account);
  }
}
export function canReplay(account: number) {
  return pending.has(account);
}
async function execute<T>(
  account: number,
  perform: () => Promise<T>,
): Promise<T> {
  try {
    const result = await perform();
    await SecureStore.deleteItemAsync(storageKey(account));
    pending.delete(account);
    return result;
  } catch (error) {
    if (
      error instanceof BookingApiError &&
      !error.uncertain &&
      !/already being processed/i.test(error.message)
    ) {
      await SecureStore.deleteItemAsync(storageKey(account));
      pending.delete(account);
    }
    throw error;
  }
}
export async function mutateOnce<T>(
  account: number,
  scope: Operation['scope'],
  perform: (key: string) => Promise<T>,
  bookingId?: number,
): Promise<T> {
  if (busy.has(account))
    throw new Error(
      'Your last request is still sending. Wait for it to finish.',
    );
  busy.add(account);
  try {
    if (await readOperation(account))
      throw new Error('Check your last request below before you send another.');
    const key = `shopper-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    const operation = { scope, key, ...(bookingId ? { bookingId } : {}) };
    const replay = () => perform(key);
    await SecureStore.setItemAsync(
      storageKey(account),
      JSON.stringify(operation),
    );
    pending.set(account, { operation, replay });
    return await execute(account, replay);
  } finally {
    busy.delete(account);
  }
}
export async function replayOperation(account: number) {
  const saved = pending.get(account);
  if (!saved || busy.has(account))
    throw new Error(
      'Your last request isn’t on this phone anymore. Check whether it went through, or check your bookings, before you send a new one.',
    );
  busy.add(account);
  try {
    return await execute(account, saved.replay);
  } finally {
    busy.delete(account);
  }
}
