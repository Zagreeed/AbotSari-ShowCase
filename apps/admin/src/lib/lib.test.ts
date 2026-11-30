import { describe, expect, it, vi } from 'vitest';

import { classifyVerifyError } from '@/features/auth/messages';
import { deviceName } from '@/features/auth/device-name';
import { rangesFor } from '@/features/overview/queries';
import { busiestWeekday, cumulative, daily, typeShares } from '@/lib/series';

import {
  addDays,
  eachDay,
  formatAge,
  manilaToday,
  percentChange,
} from './format';
import { safeRedirect } from './redirect';
import {
  clearSession,
  getSession,
  getToken,
  onSessionExpire,
  setSession,
} from './token';

describe('token storage (KNOWN-PROBLEMS P1, P2)', () => {
  it('keeps the token in sessionStorage only, never localStorage', () => {
    setSession({ token: '1|abc', expiresAt: '2026-10-31T09:42:00Z' });
    expect(getToken()).toBe('1|abc');
    expect(sessionStorage.getItem('abotsari.admin.session')).toContain('1|abc');
    expect(JSON.stringify({ ...localStorage })).not.toContain('1|abc');
    clearSession();
    expect(getToken()).toBeNull();
    expect(sessionStorage.getItem('abotsari.admin.session')).toBeNull();
  });

  it('treats a token past its expires_at as signed out, before any call', () => {
    setSession({ token: '1|old', expiresAt: '2026-10-31T01:41:59Z' });
    expect(getSession()).toBeNull();
  });

  it('fires the expiry listener when the token runs out while open', async () => {
    const expired = vi.fn();
    onSessionExpire(expired);
    setSession({
      token: '1|soon',
      expiresAt: new Date(Date.now() + 5).toISOString(),
    });
    // Only Date is faked, so the real timer fires; nudge the clock past expires_at too.
    vi.setSystemTime(Date.now() + 10);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(expired).toHaveBeenCalledOnce();
    expect(getToken()).toBeNull();
    vi.setSystemTime(new Date('2026-10-31T01:42:00Z'));
  });
});

describe('safeRedirect', () => {
  it.each([
    ['/', '/'],
    ['/?period=7d', '/?period=7d'],
    ['https://evil.test/', '/'],
    ['//evil.test', '/'],
    ['/\\evil.test', '/'],
    ['javascript:alert(1)', '/'],
    ['/login?reason=expired', '/'],
    [undefined, '/'],
  ])('%s -> %s', (input, expected) =>
    expect(safeRedirect(input)).toBe(expected),
  );
});

describe('Manila dates', () => {
  it('names today in Manila, which is ahead of UTC', () => {
    expect(manilaToday(new Date('2026-10-30T16:30:00Z'))).toBe('2026-10-31');
    expect(manilaToday(new Date('2026-10-30T15:59:00Z'))).toBe('2026-10-30');
  });

  it('builds periods and the same span just before them', () => {
    expect(rangesFor('30d', '2026-10-31')).toEqual({
      current: { from: '2026-10-02', to: '2026-10-31' },
      previous: { from: '2026-09-02', to: '2026-10-01' },
    });
    expect(rangesFor('today', '2026-10-31').previous).toEqual({
      from: '2026-10-30',
      to: '2026-10-30',
    });
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(eachDay('2026-10-30', '2026-11-01')).toEqual([
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
    ]);
  });

  it('says how long something waited', () => {
    const now = Date.parse('2026-10-31T01:42:00Z');
    expect(formatAge('2026-10-31T01:30:00Z', now)).toBe('12 min');
    expect(formatAge('2026-10-30T20:42:00Z', now)).toBe('5 h');
    expect(formatAge('2026-10-28T23:42:00Z', now)).toBe('2 d 2 h');
  });

  it('only compares with a real previous figure', () => {
    expect(percentChange(112, 100)).toBe(12);
    expect(percentChange(5, 0)).toBeNull();
  });
});

describe('overview series', () => {
  const range = { from: '2026-10-29', to: '2026-10-31' };

  it('fills days without rows with zero, from {} or a map', () => {
    expect(daily({}, range).map((p) => p.value)).toEqual([0, 0, 0]);
    expect(daily({ '2026-10-30': '12.50' }, range).map((p) => p.value)).toEqual(
      [0, 12.5, 0],
    );
  });

  it('runs a total up to the figure the API gave', () => {
    expect(
      cumulative(10, daily({ '2026-10-30': 2, '2026-10-31': 1 }, range)).map(
        (p) => p.value,
      ),
    ).toEqual([7, 9, 10]);
  });

  it('splits booking types into shares that add up to 100', () => {
    expect(typeShares({ walk_in: 1, pre_scheduled: 1, on_demand: 1 })).toEqual({
      walkIn: 33,
      scheduled: 33,
      onDemand: 34,
    });
    expect(typeShares({})).toBeNull();
  });

  it('names a busiest weekday only with two weeks to compare', () => {
    const twoWeeks = daily(
      { '2026-10-24': 9, '2026-10-31': 9 },
      { from: '2026-10-18', to: '2026-10-31' },
    );
    expect(busiestWeekday(twoWeeks)).toBe('Saturday');
    expect(busiestWeekday(daily({}, range))).toBeNull();
  });
});

describe('auth helpers', () => {
  it('tells verify failures apart by the API wording', () => {
    expect(
      classifyVerifyError(
        'This administrator login challenge is invalid or expired.',
      ),
    ).toBe('expired');
    expect(
      classifyVerifyError(
        'This administrator login challenge cannot be used from this address.',
      ),
    ).toBe('other-address');
    expect(
      classifyVerifyError('The administrator login code is invalid.'),
    ).toBe('invalid');
  });

  it('names the token after the browser', () => {
    expect(deviceName('Mozilla/5.0 Chrome/140.0 Safari/537.36 Edg/140.0')).toBe(
      'AbotSari Admin (Edge)',
    );
    expect(deviceName('Mozilla/5.0 Firefox/140.0')).toBe(
      'AbotSari Admin (Firefox)',
    );
    expect(deviceName('curl/8')).toBe('AbotSari Admin (browser)');
  });
});
