import { requireOptionalNativeModule } from 'expo';
import { router, usePathname, type Href } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useSession } from '@/features/auth/session-provider';
import { notificationHref, pushTarget } from './notification-href';
import {
  markRead,
  notificationsKey,
  registerDevice,
} from './notifications-api';

type Notifications = typeof import('expo-notifications');
type Response = import('expo-notifications').NotificationResponse;

/** Must match `channel_id` in the backend's FcmPayloadBuilder and `defaultChannel` in app.json. */
const CHANNEL = 'default';

let loaded: Notifications | null | undefined;
/**
 * The module is evaluated only once the installed APK is known to carry it: an older development
 * build has no native push and cannot gain it through a Metro reload. Android only for now.
 */
function notifications(): Notifications | null {
  if (loaded !== undefined) return loaded;
  if (
    Platform.OS !== 'android' ||
    !requireOptionalNativeModule('ExpoPushTokenManager')
  )
    return (loaded = null);
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Evaluate only after checking the installed APK.
  const module: Notifications = require('expo-notifications');
  module.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  return (loaded = module);
}

export type PushPermission = 'granted' | 'denied' | 'unavailable';

/** Whether this phone will show AbotSari's notifications, for the inbox's settings row. */
export function usePushPermission(): PushPermission | undefined {
  const [permission, setPermission] = useState<PushPermission>();
  useEffect(() => {
    const check = () => {
      const module = notifications();
      if (!module) return setPermission('unavailable');
      void module
        .getPermissionsAsync()
        .then((p) => setPermission(p.granted ? 'granted' : 'denied'))
        .catch(() => setPermission('unavailable'));
    };
    check();
    // Coming back from system settings is the moment it may have changed.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, []);
  return permission;
}

// Taps already acted on, so a remount (sign out and in) never replays an old one.
const handled = new Set<string>();

/**
 * Registers this phone for the signed-in account and opens whatever a tapped notification points
 * at. A push only ever triggers a re-read: it refreshes what is on screen and never stands in for
 * the server's answer. Mounted once by the private layout, which only verified accounts reach.
 */
export function usePush() {
  const { actor, user } = useSession();
  const queries = useQueryClient();
  const pathname = usePathname();
  const pending = useRef<Href | undefined>(undefined);
  const here = useRef(pathname);
  const userId = user?.id;

  useEffect(() => {
    const module = notifications();
    if (!module || !userId || !actor) return;
    let live = true;
    // A failed registration is retried on the next launch or token rotation; it never blocks the app.
    const register = (token: string) =>
      registerDevice(token).catch(() => undefined);
    const open = (response: Response | null) => {
      if (!response || handled.has(response.notification.request.identifier))
        return;
      handled.add(response.notification.request.identifier);
      const { request } = response.notification;
      const remote = (request.trigger as { remoteMessage?: { data?: unknown } })
        ?.remoteMessage?.data;
      const target = pushTarget(
        Object.keys(request.content.data ?? {}).length
          ? request.content.data
          : remote,
      );
      if (target.notificationId)
        void markRead(target.notificationId)
          .catch(() => undefined)
          .finally(() =>
            queries.invalidateQueries({ queryKey: notificationsKey }),
          );
      const href = notificationHref(actor, target.type, target.bookingId);
      if (here.current === '/') pending.current = href;
      else router.push(href);
    };

    void (async () => {
      await module.setNotificationChannelAsync(CHANNEL, {
        name: 'Bookings and parcels',
        importance: module.AndroidImportance.HIGH,
      });
      const current = await module.getPermissionsAsync();
      const granted =
        current.granted ||
        (current.canAskAgain &&
          (await module.requestPermissionsAsync()).granted);
      if (!granted || !live) return;
      const token = await module.getDevicePushTokenAsync();
      if (live) await register(String(token.data));
    })().catch(() => undefined);
    void module
      .getLastNotificationResponseAsync()
      .then((response) => live && open(response));

    const subscriptions = [
      module.addPushTokenListener((token) => void register(String(token.data))),
      module.addNotificationResponseReceivedListener(open),
      // Whatever screen is open re-reads its record; only active queries refetch.
      module.addNotificationReceivedListener(
        () => void queries.invalidateQueries(),
      ),
    ];
    return () => {
      live = false;
      subscriptions.forEach((subscription) => subscription.remove());
    };
  }, [actor, userId, queries]);

  // A cold-start tap waits until the private index has redirected to the actor's Home, so the
  // destination opens above Home and Back lands somewhere real.
  useEffect(() => {
    here.current = pathname;
    if (!pending.current || pathname === '/') return;
    const href = pending.current;
    pending.current = undefined;
    router.push(href);
  }, [pathname]);
}
