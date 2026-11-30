import { useLocalSearchParams } from 'expo-router';
import { ReviewScreen } from '@/features/review/review-screen';

export default function Review() {
  const { booking, score } = useLocalSearchParams<{
    booking: string;
    score?: string;
  }>();
  const tapped = Number(score);
  return (
    <ReviewScreen
      key={booking}
      id={Number(booking)}
      initialScore={
        Number.isInteger(tapped) && tapped >= 1 && tapped <= 5 ? tapped : 0
      }
    />
  );
}
