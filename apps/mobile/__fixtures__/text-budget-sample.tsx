// Not part of the app. The budgets checker is pointed at this file by
// __tests__/text-budget-check.test.ts, so every string below is deliberate.
import { View } from 'react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';

export function Sample({ parcel }: { parcel: number }) {
  return (
    <View>
      {/* Budgeted in text-fits.test.ts. */}
      <Text>Booking completed</Text>
      {/* Not budgeted anywhere, and not in the baseline. */}
      <AppButton label="Unmeasured sample label" onPress={() => {}} />
      {/* A template whose shape is covered by 'Parcel 5 received'. */}
      <Text>{`Parcel ${parcel} received`}</Text>
    </View>
  );
}
