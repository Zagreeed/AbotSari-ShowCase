import { Redirect, router, useLocalSearchParams } from 'expo-router';
import type { BookingApiError } from '@/features/booking/booking-api';
import { useOnline } from '@/features/booking/booking-ui';
import { peso } from '@/features/booking/draft';
import { OfflineNotice } from '@/features/booking/payment-ui';
import { OwnerOnly } from '../application-ui';
import { bookingPath } from '../booking-flow/flow-ui';
import { useOwnerBooking, type OwnerBooking } from './scan-api';
import { useScanSession } from './scan-session';
import {
  Actions,
  CentredResult,
  Facts,
  LoadingCard,
  ParcelRows,
  ParcelSlip,
  parcelsOf,
  ResultHead,
  ScanPage as Page,
  statusPill,
  Tracker,
  WhoCard,
} from './scan-ui';

const home = () => router.dismissTo('/store-owner/home');

/**
 * scan-found: a booking QR opened a pending Walk-In request. Reviewing, accepting, declining and the
 * cash at the counter are the booking flow's own screens, so Scan and Bookings draw the same ones.
 */
export function WalkInScreen() {
  const { booking } = useLocalSearchParams<{ booking: string }>();
  return (
    <OwnerOnly>
      <WalkIn id={Number(booking)} />
    </OwnerOnly>
  );
}

/** The booking and its parcels: one slip for a single parcel, a row each for several. */
function Who({ b }: { b: OwnerBooking }) {
  const parcels = parcelsOf(b);
  const only = parcels.length === 1 ? parcels[0] : undefined;
  return (
    <WhoCard booking={b}>
      {only ? (
        <ParcelSlip parcel={only} pill={statusPill(only)} />
      ) : (
        <ParcelRows parcels={parcels} pillFor={statusPill} />
      )}
    </WhoCard>
  );
}

function WalkIn({ id }: { id: number }) {
  const query = useOwnerBooking(id);
  const qr = useScanSession((s) => s.bookingQr[id]);
  const online = useOnline();
  const b = query.data;
  if (!b)
    return (
      <Page
        title="Walk-In request"
        footer={
          query.error ? (
            <Actions
              primary={{
                label: 'Reload booking',
                onPress: () => void query.refetch(),
              }}
              secondary={{ label: 'Back to Home', onPress: home }}
            />
          ) : undefined
        }
      >
        {query.error ? (
          <CentredResult
            disc="blocked"
            title="This booking could not load"
            body={(query.error as BookingApiError).message}
          />
        ) : !online ? (
          <OfflineNotice consequence="Reconnect to load this booking." />
        ) : (
          <LoadingCard />
        )}
      </Page>
    );

  // Anything past "found" — decided, paid, or a QR the app no longer holds — is the booking page's.
  if (b.status !== 'pending' || !qr) return <Redirect href={bookingPath(id)} />;

  return (
    <Page
      title="Walk-In request found"
      footer={
        <Actions
          primary={{
            label: 'Review Walk-In booking',
            onPress: () => router.push(bookingPath(id)),
          }}
        />
      }
    >
      {!online && (
        <OfflineNotice
          updatedAt={query.dataUpdatedAt}
          consequence="Reconnect before you accept or decline."
        />
      )}
      <ResultHead
        disc="found"
        title="Ready to review"
        body="This booking QR opens a request. It does not release a parcel."
      />
      <Who b={b} />
      <Tracker
        stage={0}
        line="Review the request, then accept it."
        next="Next: payment, after you accept."
      />
      <Facts rows={[['Parcel fee', peso(b.service_fee)]]} />
    </Page>
  );
}
