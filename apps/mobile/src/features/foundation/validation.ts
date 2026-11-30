import { z } from 'zod';

export const foundationFormSchema = z.object({
  email: z.email('Enter a valid email address.'),
});

export type FoundationFormValues = z.infer<typeof foundationFormSchema>;
