import { z } from 'zod';

const emailSchema = z
  .string()
  .transform((value) => value.trim())
  .pipe(
    z
      .string()
      .min(1, 'Enter your email address.')
      .max(255, 'Email address must be 255 characters or fewer.')
      .email('Enter a valid email address.')
      .transform((value) => value.toLowerCase()),
  );

const nameSchema = (label: string) =>
  z
    .string()
    .transform((value) => value.trim())
    .pipe(
      z
        .string()
        .min(1, `Enter your ${label.toLowerCase()}.`)
        .max(100, `${label} must be 100 characters or fewer.`),
    );

export function normalizePhilippineMobile(value: string): string {
  const compact = value.replace(/[\s()-]/g, '');
  return compact.startsWith('09')
    ? `+63${compact.slice(1)}`
    : /^9\d{9}$/.test(compact)
      ? `+63${compact}`
      : compact;
}

const mobileSchema = z
  .string()
  .transform((value) => normalizePhilippineMobile(value.trim()))
  .pipe(
    z
      .string()
      .regex(
        /^\+639\d{9}$/,
        'Enter a Philippine mobile number such as 917 123 4567 (country code +63).',
      ),
  );

const passwordSchema = z
  .string()
  .min(1, 'Enter a password.')
  .min(8, 'Password must be at least 8 characters.')
  .regex(/[A-Za-z]/, 'Password must include at least one letter.')
  .regex(/\d/, 'Password must include at least one number.');

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.'),
});

export const signUpSchema = z
  .object({
    firstName: nameSchema('First name'),
    lastName: nameSchema('Last name'),
    email: emailSchema,
    mobileNumber: mobileSchema,
    password: passwordSchema,
    passwordConfirmation: z.string().min(1, 'Confirm your password.'),
    acceptedTerms: z.boolean().refine(Boolean, {
      message: 'Accept the Terms and Privacy Policy to continue.',
    }),
  })
  .refine((values) => values.password === values.passwordConfirmation, {
    path: ['passwordConfirmation'],
    message: 'Passwords do not match.',
  });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    passwordConfirmation: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((values) => values.password === values.passwordConfirmation, {
    path: ['passwordConfirmation'],
    message: 'Passwords do not match.',
  });

export type SignInInput = z.input<typeof signInSchema>;
export type SignUpInput = z.input<typeof signUpSchema>;
