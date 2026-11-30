import { zodResolver } from '@hookform/resolvers/zod';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Controller, useForm } from 'react-hook-form';
import { Button, Text, TextInput, View } from 'react-native';

import {
  foundationFormSchema,
  type FoundationFormValues,
} from '@/features/foundation/validation';

function TestForm() {
  const {
    control,
    formState: { errors },
    handleSubmit,
  } = useForm<FoundationFormValues>({
    resolver: zodResolver(foundationFormSchema),
    defaultValues: { email: '' },
  });

  return (
    <View>
      <Controller
        control={control}
        name="email"
        render={({ field: { onChange, value } }) => (
          <TextInput
            accessibilityLabel="Email"
            onChangeText={onChange}
            value={value}
          />
        )}
      />
      {errors.email ? <Text>{errors.email.message}</Text> : null}
      <Button title="Continue" onPress={handleSubmit(() => undefined)} />
    </View>
  );
}

it('uses the Zod resolver with React Hook Form', async () => {
  render(<TestForm />);
  fireEvent.changeText(screen.getByLabelText('Email'), 'not-an-email');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  });

  expect(screen.getByText('Enter a valid email address.')).toBeOnTheScreen();
});
