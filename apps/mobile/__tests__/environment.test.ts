import { parseEnvironment } from '@/lib/environment';

describe('environment', () => {
  it('accepts an absolute API v1 URL', () => {
    expect(
      parseEnvironment({
        EXPO_PUBLIC_API_BASE_URL: 'http://10.0.2.2:8000/api/v1',
      }),
    ).toEqual({ EXPO_PUBLIC_API_BASE_URL: 'http://10.0.2.2:8000/api/v1' });
  });

  it.each(['api/v1', 'https://example.com/api', 'https://example.com/api/v1/'])(
    'rejects invalid base URL %s',
    (value) => {
      expect(() =>
        parseEnvironment({ EXPO_PUBLIC_API_BASE_URL: value }),
      ).toThrow();
    },
  );
});
