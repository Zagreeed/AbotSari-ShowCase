import { useLocalSearchParams } from 'expo-router';
import { BookingWizard } from '@/features/booking/booking-wizard';
export default function Book() {
  const { store } = useLocalSearchParams<{ store: string }>();
  return <BookingWizard key={store} storeId={Number(store)} />;
}
