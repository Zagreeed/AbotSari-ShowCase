import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Platform } from 'react-native';
import { result } from '@/features/booking/booking-api';
import { getApiClient, type components } from '@/lib/api-client';

export type AppNotification = components['schemas']['NotificationResource'];

const client = () => getApiClient();
/** Every notification query starts here, so one invalidation refreshes the list and the badge. */
export const notificationsKey = ['notifications'] as const;

export function useNotifications(unread: boolean) {
  return useInfiniteQuery({
    queryKey: [...notificationsKey, 'list', { unread }],
    queryFn: ({ pageParam }) =>
      result(
        client().GET('/notifications', {
          params: { query: { page: pageParam, per_page: 20, unread } },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.current_page < last.meta.last_page
        ? last.meta.current_page + 1
        : undefined,
  });
}

export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: [...notificationsKey, 'unread-count'],
    queryFn: () =>
      result(client().GET('/notifications/unread-count')).then(
        (r) => r.data.count,
      ),
    enabled,
  });
}

/** Read state is a harmless flag, so these refresh the inbox afterwards rather than guessing. */
export function useMarkRead() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: markRead,
    onSettled: () => queries.invalidateQueries({ queryKey: notificationsKey }),
  });
}

export function useMarkAllRead() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: () => result(client().POST('/notifications/read-all')),
    onSettled: () => queries.invalidateQueries({ queryKey: notificationsKey }),
  });
}

export function registerDevice(pushToken: string) {
  return result(
    client().POST('/devices', {
      body: {
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        push_token: pushToken,
        label: `AbotSari ${Platform.OS}`,
      },
    }),
  );
}

export function markRead(id: number) {
  return result(
    client().PATCH('/notifications/{notification}/read', {
      params: { path: { notification: id } },
    }),
  );
}
