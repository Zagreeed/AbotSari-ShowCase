export type AuthActor = 'shopper' | 'store-owner';

export type SignInValues = {
  email: string;
  password: string;
};

export type SignUpValues = {
  firstName: string;
  lastName: string;
  email: string;
  mobileNumber: string;
  password: string;
  passwordConfirmation: string;
  acceptedTerms: boolean;
};

export type ResetPasswordValues = {
  email: string;
  token: string;
  password: string;
  passwordConfirmation: string;
};

export type AuthStatus = {
  tone: 'info' | 'warning' | 'danger' | 'success';
  message: string;
  detail?: string;
};
