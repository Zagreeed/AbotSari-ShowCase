import {
  dayGroup,
  notificationHref,
  pushTarget,
} from '@/features/notifications/notification-href';

describe('dayGroup', () => {
  it('groups by the Manila calendar day', () => {
    const today = '2026-11-12';
    expect(dayGroup('2026-11-12T03:00:00Z', today)).toBe('Today');
    // 00:30 on the 12th in Manila, still the 11th in UTC.
    expect(dayGroup('2026-11-11T16:30:00Z', today)).toBe('Today');
    expect(dayGroup('2026-11-11T15:30:00Z', today)).toBe('Yesterday');
    expect(dayGroup('2026-11-09T03:00:00Z', today)).toBe('Earlier');
    expect(dayGroup(null, today)).toBe('Earlier');
  });
});

describe('notificationHref', () => {
  it('opens the shopper booking, or the inbox when there is none', () => {
    expect(notificationHref('shopper', 'payment.reference.confirmed', 12)).toBe(
      '/shopper/bookings/12',
    );
    expect(notificationHref('shopper', 'booking.rating_reminder', null)).toBe(
      '/shopper/alerts',
    );
  });

  it('routes owner parcel events to the parcel record and the rest to the booking', () => {
    expect(notificationHref('store-owner', 'parcel.pickup_reminder', 7)).toBe(
      '/store-owner/parcels/7',
    );
    expect(
      notificationHref(
        'store-owner',
        'deferred_cod.reimbursement_submitted',
        7,
      ),
    ).toBe('/store-owner/parcels/7');
    expect(
      notificationHref('store-owner', 'payment.reference.submitted', 7),
    ).toBe('/store-owner/booking/7');
    expect(notificationHref('store-owner', 'booking.submitted', 7)).toBe(
      '/store-owner/booking/7',
    );
  });

  it('sends store-level owner news to Home and anything unknown to the inbox', () => {
    expect(
      notificationHref('store-owner', 'store_application.approved', null),
    ).toBe('/store-owner/home');
    expect(notificationHref('store-owner', 'store.credits_low', null)).toBe(
      '/store-owner/home',
    );
    expect(
      notificationHref('store-owner', 'credit_purchase.confirmed', null),
    ).toBe('/store-owner/home');
    expect(notificationHref('store-owner', 'something.new', null)).toBe(
      '/store-owner/alerts',
    );
  });
});

describe('pushTarget', () => {
  it('parses the string-only FCM data and drops anything malformed', () => {
    expect(
      pushTarget({
        notification_id: '5',
        type: 'booking.accepted',
        booking_id: '9',
      }),
    ).toEqual({ notificationId: 5, bookingId: 9, type: 'booking.accepted' });
    expect(pushTarget({ booking_id: 'x', notification_id: '-1' })).toEqual({
      notificationId: undefined,
      bookingId: undefined,
      type: '',
    });
    expect(pushTarget(undefined).type).toBe('');
  });
});
