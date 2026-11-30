import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { result } from '@/features/booking/booking-api';
import { filePart } from '@/features/booking/booking-native';
import { getApiClient, type components } from '@/lib/api-client';
import type { UploadFile } from '../application-api';

const client = () => getApiClient();
const header = (key: string) => ({ header: { 'Idempotency-Key': key } });
const POLL = 30_000;
const nextPage = (last: {
  meta: { current_page: number; last_page: number };
}) =>
  last.meta.current_page < last.meta.last_page
    ? last.meta.current_page + 1
    : undefined;

/**
 * In progress: every active booking, a card per booking. The server pages them; the screen draws
 * a booking once whichever page holds it. Its own key, so Home's single-page read never shares it.
 */
export function useActiveBookings(live: boolean) {
  return useInfiniteQuery({
    queryKey: [
      'store-owner',
      'bookings',
      { status: 'active', list: 'parcels' },
    ],
    queryFn: ({ pageParam }) =>
      result(
        client().GET('/store-owner/bookings', {
          params: {
            query: { status: 'active', per_page: 100, page: pageParam },
          },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    refetchInterval: live ? POLL : false,
  });
}

/** History: completed handovers only, newest completion first, 15 a page. */
export function useParcelHistory(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['store-owner', 'transactions', { status: 'completed' }],
    queryFn: ({ pageParam }) =>
      result(
        client().GET('/store-owner/transactions', {
          params: { query: { status: 'completed', page: pageParam } },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    enabled,
  });
}

/** The same dashboard read Home makes (same key): the tally's held and arriving counts. */
export function useDashboard(live: boolean) {
  return useQuery({
    queryKey: ['store-owner', 'dashboard'],
    queryFn: () =>
      result(client().GET('/store-owner/dashboard/summary')).then(
        (r) => r.data,
      ),
    refetchInterval: live ? POLL : false,
  });
}

/** The parcel space, as Home reads it (same key). */
export function useAvailability() {
  return useQuery({
    queryKey: ['store-owner', 'availability'],
    queryFn: () =>
      result(client().GET('/store-owner/store/availability')).then(
        (r) => r.data,
      ),
  });
}

const photoForm = (photo: UploadFile) => () => {
  const form = new FormData();
  form.append('receipt_photo', filePart(photo), photo.name);
  return form;
};

/** Every parcel custody call. None is retried here or by Query: the screens re-read status instead. */
export const parcelsApi = {
  receive: (booking: number, parcel: number, photo: UploadFile, key: string) =>
    result(
      client().POST(
        '/store-owner/bookings/{booking}/parcels/{parcel}/receive',
        {
          params: { path: { booking, parcel }, ...header(key) },
          body: {} as components['schemas']['ReceiveParcelRequest'],
          bodySerializer: photoForm(photo),
        },
      ),
    ).then((r) => r.data),
  replacePhoto: (
    booking: number,
    parcel: number,
    photo: UploadFile,
    key: string,
  ) =>
    result(
      client().POST(
        '/store-owner/bookings/{booking}/parcels/{parcel}/receipt-photo',
        {
          params: { path: { booking, parcel }, ...header(key) },
          body: {} as components['schemas']['ReplaceReceiptPhotoRequest'],
          bodySerializer: photoForm(photo),
        },
      ),
    ).then((r) => r.data),
  payCourier: (booking: number, parcel: number, amount: string, key: string) =>
    result(
      client().POST(
        '/store-owner/bookings/{booking}/parcels/{parcel}/courier-settlement/payment',
        {
          params: { path: { booking, parcel }, ...header(key) },
          body: { actual_cod_amount: Number(amount) },
          bodySerializer: () => {
            const form = new FormData();
            form.append('actual_cod_amount', amount);
            return form;
          },
        },
      ),
    ).then((r) => r.data),
};
