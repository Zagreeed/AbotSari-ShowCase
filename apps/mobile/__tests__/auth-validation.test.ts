import {
  normalizePhilippineMobile,
  signInSchema,
  signUpSchema,
} from '@/features/auth/validation';

const validRegistration = {
  firstName: ' Ana ',
  lastName: ' Santos ',
  email: ' ANA@Example.COM ',
  mobileNumber: '0917 123 4567',
  password: 'Neighbor1',
  passwordConfirmation: 'Neighbor1',
  acceptedTerms: true,
};

it('normalizes authentication values for the Laravel contract', () => {
  expect(
    signInSchema.parse({ email: ' ANA@Example.COM ', password: 'secret' }),
  ).toEqual({ email: 'ana@example.com', password: 'secret' });
  expect(signUpSchema.parse(validRegistration)).toEqual({
    ...validRegistration,
    firstName: 'Ana',
    lastName: 'Santos',
    email: 'ana@example.com',
    mobileNumber: '+639171234567',
  });
  expect(normalizePhilippineMobile('+639171234567')).toBe('+639171234567');
  expect(normalizePhilippineMobile('917 123 4567')).toBe('+639171234567');
});

it.each([
  [{ ...validRegistration, firstName: '' }, 'Enter your first name.'],
  [
    { ...validRegistration, lastName: 'x'.repeat(101) },
    'Last name must be 100 characters or fewer.',
  ],
  [{ ...validRegistration, email: 'invalid' }, 'Enter a valid email address.'],
  [
    { ...validRegistration, mobileNumber: '555' },
    'Enter a Philippine mobile number such as 917 123 4567 (country code +63).',
  ],
  [
    {
      ...validRegistration,
      password: 'letters',
      passwordConfirmation: 'letters',
    },
    'Password must include at least one number.',
  ],
  [
    { ...validRegistration, passwordConfirmation: 'Neighbor2' },
    'Passwords do not match.',
  ],
  [
    { ...validRegistration, acceptedTerms: false },
    'Accept the Terms and Privacy Policy to continue.',
  ],
])(
  'rejects invalid registration input with recovery copy',
  (input, message) => {
    const result = signUpSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.message)).toContain(
        message,
      );
    }
  },
);
