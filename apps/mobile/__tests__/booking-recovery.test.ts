import * as SecureStore from 'expo-secure-store';
import { bookingApi, BookingApiError } from '@/features/booking/booking-api';
import {
  canReplay,
  closeOperation,
  clearInMemoryOperations,
  mutateOnce,
  readOperation,
  replayOperation,
  resolveOperation,
} from '@/features/booking/recovery';
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('@/features/booking/booking-api', () => ({
  ...jest.requireActual('@/features/booking/booking-api'),
  bookingApi: { operation: jest.fn(), closeOperation: jest.fn() },
}));
const saved = new Map<string, string>();
beforeEach(() => {
  saved.clear();
  clearInMemoryOperations();
  jest.clearAllMocks();
  jest
    .mocked(SecureStore.getItemAsync)
    .mockImplementation(async (key) => saved.get(key) ?? null);
  jest
    .mocked(SecureStore.setItemAsync)
    .mockImplementation(async (key, value) => {
      saved.set(key, value);
    });
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => {
    saved.delete(key);
  });
});
it('persists only recovery identifiers and replays an uncertain mutation with the identical key', async () => {
  const request = jest
    .fn()
    .mockRejectedValueOnce(new BookingApiError('lost'))
    .mockResolvedValueOnce({ id: 9 });
  await expect(mutateOnce(1, 'booking.create', request)).rejects.toThrow(
    'lost',
  );
  expect(await readOperation(1)).toEqual({
    scope: 'booking.create',
    key: expect.any(String),
  });
  expect(await readOperation(2)).toBeNull();
  await expect(mutateOnce(1, 'booking.create', request)).rejects.toThrow(
    'Check your last request',
  );
  await replayOperation(1);
  expect(request.mock.calls[0]).toEqual(request.mock.calls[1]);
  expect(request).toHaveBeenCalledTimes(2);
  expect(await readOperation(1)).toBeNull();
});
it('never interprets an unknown lookup as failure and recovers a completed booking after restart', async () => {
  await expect(
    mutateOnce(1, 'booking.create', async () => {
      throw new BookingApiError('lost');
    }),
  ).rejects.toThrow();
  clearInMemoryOperations();
  expect(canReplay(1)).toBe(false);
  jest.mocked(bookingApi.operation).mockResolvedValueOnce({
    status: 'unknown',
    booking_id: null,
    payment_reference_id: null,
  });
  expect((await resolveOperation(1))?.status).toBe('unknown');
  expect(await readOperation(1)).not.toBeNull();
  jest.mocked(bookingApi.operation).mockResolvedValueOnce({
    status: 'completed',
    booking_id: 3,
    payment_reference_id: null,
  });
  expect((await resolveOperation(1))?.booking_id).toBe(3);
  expect(await readOperation(1)).toBeNull();
});
it('clears definitive validation failure and never sends when secure storage fails', async () => {
  await expect(
    mutateOnce(1, 'booking.create', async () => {
      throw new BookingApiError('invalid', 422);
    }),
  ).rejects.toThrow();
  expect(await readOperation(1)).toBeNull();
  jest
    .mocked(SecureStore.setItemAsync)
    .mockRejectedValueOnce(new Error('storage'));
  const send = jest.fn();
  await expect(mutateOnce(1, 'booking.create', send)).rejects.toThrow(
    'storage',
  );
  expect(send).not.toHaveBeenCalled();
});

it('unlocks after restart only when the server confirms closure and preserves uncertain closure', async () => {
  await expect(
    mutateOnce(1, 'booking.create', async () => {
      throw new BookingApiError('lost');
    }),
  ).rejects.toThrow();
  clearInMemoryOperations();
  jest
    .mocked(bookingApi.closeOperation)
    .mockRejectedValueOnce(new BookingApiError('offline'));
  await expect(closeOperation(1)).rejects.toThrow('offline');
  expect(await readOperation(1)).not.toBeNull();
  jest.mocked(bookingApi.closeOperation).mockResolvedValueOnce({
    status: 'closed',
    booking_id: null,
    payment_reference_id: null,
  });
  expect((await closeOperation(1))?.status).toBe('closed');
  expect(await readOperation(1)).toBeNull();
  const next = jest.fn().mockResolvedValue({ id: 9 });
  await mutateOnce(1, 'booking.create', next);
  expect(next).toHaveBeenCalledTimes(1);
});

it('does not erase a newer operation when an older lookup returns late', async () => {
  await expect(
    mutateOnce(1, 'booking.create', async () => {
      throw new BookingApiError('lost');
    }),
  ).rejects.toThrow();
  let finishLookup!: (value: {
    status: string;
    booking_id: number;
    payment_reference_id: null;
  }) => void;
  jest.mocked(bookingApi.operation).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishLookup = resolve;
      }),
  );
  const lookup = resolveOperation(1);
  await Promise.resolve();
  await Promise.resolve();
  jest.mocked(bookingApi.closeOperation).mockResolvedValueOnce({
    status: 'closed',
    booking_id: null,
    payment_reference_id: null,
  });
  await closeOperation(1);
  await expect(
    mutateOnce(1, 'booking.create', async () => {
      throw new BookingApiError('new lost');
    }),
  ).rejects.toThrow();
  const newer = await readOperation(1);
  finishLookup({
    status: 'completed',
    booking_id: 99,
    payment_reference_id: null,
  });
  await lookup;
  expect(await readOperation(1)).toEqual(newer);
});

it('leaves the request still being sent to its own caller', async () => {
  // A completed lookup that overtook the live create used to navigate a second time, without
  // the confirmation the create itself was about to open.
  let finishCreate!: (value: { id: number }) => void;
  const create = mutateOnce(
    1,
    'booking.create',
    () => new Promise<{ id: number }>((resolve) => (finishCreate = resolve)),
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(await readOperation(1)).not.toBeNull();
  expect(await resolveOperation(1)).toBeNull();
  expect(bookingApi.operation).not.toHaveBeenCalled();
  finishCreate({ id: 8 });
  await expect(create).resolves.toEqual({ id: 8 });
});

it('drops a lookup whose operation the live request settled meanwhile', async () => {
  await expect(
    mutateOnce(1, 'booking.create', async () => {
      throw new BookingApiError('lost');
    }),
  ).rejects.toThrow();
  jest.mocked(bookingApi.operation).mockImplementationOnce(async () => {
    saved.clear();
    return { status: 'completed', booking_id: 8, payment_reference_id: null };
  });
  expect(await resolveOperation(1)).toBeNull();
});
