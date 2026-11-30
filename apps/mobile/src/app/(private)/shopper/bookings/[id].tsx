import { useEffect } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { BookingStatusScreen } from '@/features/booking/booking-status';
export default function Booking() {
  const { id, submitted, view } = useLocalSearchParams<{
    id: string;
    submitted?: string;
    view?: string;
  }>();
  // The celebration fires once, not on every remount of this route. BookingStatusScreen latches
  // the flag in a useState initialiser, so clearing the param immediately is safe — and it is what
  // makes leaving the confirmation genuinely one-way. `view` is latched the same way.
  useEffect(() => {
    if (submitted === '1') router.setParams({ submitted: '' });
  }, [submitted]);
  useEffect(() => {
    if (view) router.setParams({ view: '' });
  }, [view]);
  return (
    <BookingStatusScreen
      key={id}
      id={Number(id)}
      submitted={submitted === '1'}
      initialView={
        view === 'qr' || view === 'claim' || view === 'waiting'
          ? view
          : undefined
      }
    />
  );
}
