import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';

import { queryClient } from '@/lib/query-client';
import { useThemeChoice } from '@/lib/theme';
import { clearSession } from '@/lib/token';

import { server } from './server';

// Recharts' ResponsiveContainer and React Aria measure elements; jsdom has no layout engine.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??=
  ResizeObserverStub as unknown as typeof ResizeObserver;

// Only the clock is faked (timers stay real): it is Sat 31 Oct 2026, 9:42 AM in Manila.
export const NOW = new Date('2026-10-31T01:42:00Z');
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(NOW);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  queryClient.clear();
  clearSession();
  localStorage.clear();
  useThemeChoice.setState({ choice: 'system' });
});
afterAll(() => server.close());
