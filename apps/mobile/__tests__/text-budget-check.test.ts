/// <reference types="node" />
// Node's types are pulled in for this file alone: tsconfig limits `types` to jest so the app's
// own type space stays React Native's, and this is the one test that runs a build script.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const MOBILE = resolve(__dirname, '..');
const run = (...args: string[]) => {
  try {
    return {
      code: 0,
      out: execFileSync(
        process.execPath,
        [resolve(MOBILE, 'scripts/check-text-budgets.mjs'), ...args],
        { cwd: MOBILE, encoding: 'utf8', stdio: 'pipe' },
      ),
    };
  } catch (error) {
    const failure = error as { status: number; stderr: string };
    return { code: failure.status, out: failure.stderr };
  }
};

// The rule this enforces has been written down since 2026-09-19 and was still skipped, which
// is how a label reached a phone in a slot narrower than its only word. These two cases are
// the ratchet: a string nobody measured fails, and one that was measured does not.
it('fails on a drawn string with no width budget', () => {
  const { code, out } = run('__fixtures__/text-budget-sample.tsx');
  expect(code).toBe(1);
  expect(out).toContain('Unmeasured sample label');
  // Budgeted in text-fits.test.ts, so it is not reported.
  expect(out).not.toContain('Booking completed');
  // A template is covered by any budgeted string of its shape — here 'Parcel 5 received'.
  expect(out).not.toContain('Parcel ${} received');
});

it('passes the app as it stands, and says how much is still unmeasured', () => {
  const { code, out } = run();
  expect(code).toBe(0);
  expect(out).toMatch(/string\(s\) still carried as debt/);
});
