import { z } from 'zod';

const environmentSchema = z.object({
  EXPO_PUBLIC_API_BASE_URL: z
    .string({ error: 'EXPO_PUBLIC_API_BASE_URL is required.' })
    .url('EXPO_PUBLIC_API_BASE_URL must be an absolute URL.')
    .refine((value) => value.endsWith('/api/v1'), {
      message: 'EXPO_PUBLIC_API_BASE_URL must end in /api/v1.',
    }),
});

export type Environment = z.infer<typeof environmentSchema>;

export function parseEnvironment(input: unknown): Environment {
  return environmentSchema.parse(input);
}

export class EnvironmentError extends Error {
  constructor() {
    super('AbotSari can’t reach its servers right now. Try again later.');
    this.name = 'EnvironmentError';
    // The build's API address is missing or malformed: say how to fix it where only a developer sees it.
    if (__DEV__)
      console.warn(
        'EXPO_PUBLIC_API_BASE_URL must be an absolute URL ending in /api/v1 (set it in apps/mobile/.env.local, then restart Expo).',
      );
  }
}

let cachedEnvironment: Environment | undefined;

export function getEnvironment(): Environment {
  if (!cachedEnvironment) {
    const result = environmentSchema.safeParse({
      EXPO_PUBLIC_API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL,
    });
    if (!result.success) throw new EnvironmentError();
    cachedEnvironment = result.data;
  }

  return cachedEnvironment;
}
