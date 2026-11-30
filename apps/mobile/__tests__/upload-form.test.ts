import { getApiClient } from '@/lib/api-client';
import { applicationApi } from '@/features/store-owner/application-api';

class MockFile {
  constructor(public uri: string) {}
  bytes() {
    return Promise.resolve(new Uint8Array([1, 2, 3]));
  }
}
jest.mock('expo-file-system', () => ({ File: MockFile }));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));

// expo/fetch encodes a multipart part from its bytes and rejects React Native's bare
// `{ uri, name, type }` descriptor, which made every photo upload fail before it was sent. It also
// ignores append()'s filename for a non-Blob part, so the part must carry its own name.
it('sends the photo as a named file part with bytes, not a bare uri descriptor', async () => {
  const POST = jest.fn(async () => ({
    data: { data: { allowed_actions: [] } },
    response: { ok: true, status: 200 },
  }));
  jest.mocked(getApiClient).mockReturnValue({ POST } as never);
  // Node's FormData only takes real Blobs; the app's (Expo's) accepts any part with bytes().
  const parts: [string, unknown, string?][] = [];
  global.FormData = class {
    append(...part: [string, unknown, string?]) {
      parts.push(part);
    }
  } as unknown as typeof FormData;

  await applicationApi.upload(
    'government_id',
    { uri: 'file:///cache/id.jpg', name: 'id.jpg', type: 'image/jpeg' },
    'key-1',
  );
  const { bodySerializer } = (POST.mock.calls[0] as unknown[])[1] as {
    bodySerializer: () => FormData;
  };
  bodySerializer();

  const part = parts.find(([field]) => field === 'document')!;
  const sent = part[1] as { name: string; bytes: () => Promise<Uint8Array> };
  expect(sent.name).toBe('id.jpg');
  await expect(sent.bytes()).resolves.toEqual(new Uint8Array([1, 2, 3]));
});
