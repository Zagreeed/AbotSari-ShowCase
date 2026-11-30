import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { getSession } from '@/lib/token';
import { renderApp, signIn } from '@/test/render';
import { server, url } from '@/test/server';

import {
  CHALLENGE_EXPIRED,
  CHALLENGE_OTHER_ADDRESS,
  CODE_INVALID,
} from './messages';

const challenge = {
  challenge_id: '9b1f7c62-61a4-4a4c-9f54-2a7d0c8d0a11',
  expires_at: '2026-10-31T01:52:00+00:00',
};
const verified = {
  data: { id: 7, name: 'Liza Manalo', email: 'liza@abotsari.ph' },
  token: '5|real-token',
  expires_at: '2026-10-31T09:42:00+00:00',
};

function codeAccepted() {
  server.use(
    http.post(url('/admin/auth/login'), () =>
      HttpResponse.json({ data: challenge }, { status: 202 }),
    ),
  );
}

async function requestCode(email = 'liza@abotsari.ph') {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Email'), email);
  await user.click(screen.getByRole('button', { name: /send code/i }));
  return user;
}

async function enterCode(
  user: ReturnType<typeof userEvent.setup>,
  code = '481902',
) {
  await user.type(await screen.findByLabelText('Code'), code);
  await user.click(
    screen.getByRole('button', { name: /verify and open console/i }),
  );
}

const verifyFails = (message: string, status = 422) =>
  server.use(
    http.post(url('/admin/auth/verify-otp'), () =>
      HttpResponse.json({ message, errors: { otp: [message] } }, { status }),
    ),
  );

describe('sign in', () => {
  it('sends the code, verifies it, keeps the token in the session and opens Overview', async () => {
    codeAccepted();
    let sent: unknown;
    server.use(
      http.post(url('/admin/auth/verify-otp'), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(verified);
      }),
    );
    const { router } = renderApp('/login');
    const user = await requestCode('Liza@AbotSari.ph');

    // The same words for any email: the page never says whether it belongs to an administrator (P10).
    expect(
      await screen.findByText(
        /belongs to an administrator, a code is on its way/,
      ),
    ).toBeTruthy();
    await enterCode(user);

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(sent).toMatchObject({
      challenge_id: challenge.challenge_id,
      otp: '481902',
      device_name: expect.stringMatching(/^AbotSari Admin \(/),
    });
    expect(getSession()).toEqual({
      token: '5|real-token',
      expiresAt: '2026-10-31T09:42:00+00:00',
    });
    expect(
      await screen.findByRole('heading', { name: 'Overview', level: 1 }),
    ).toBeTruthy();
  });

  it('checks the email before calling and shows the server message on a 422', async () => {
    const calls = vi.fn();
    server.use(
      http.post(url('/admin/auth/login'), () => {
        calls();
        return HttpResponse.json(
          {
            message: 'The email field must be a valid email address.',
            errors: {
              email: ['The email field must be a valid email address.'],
            },
          },
          { status: 422 },
        );
      }),
    );
    renderApp('/login');
    await requestCode('not-an-email');
    expect(await screen.findByText(/Enter a full email address/)).toBeTruthy();
    expect(calls).not.toHaveBeenCalled();

    const user = userEvent.setup();
    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'a@b.co');
    await user.click(screen.getByRole('button', { name: /send code/i }));
    expect(
      await screen.findByText('The email field must be a valid email address.'),
    ).toBeTruthy();
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe(
      'a@b.co',
    );
  });

  it('counts down a 429 from Retry-After and locks the button until then', async () => {
    server.use(
      http.post(url('/admin/auth/login'), () =>
        HttpResponse.json(
          { message: 'Too Many Attempts.' },
          { status: 429, headers: { 'Retry-After': '42' } },
        ),
      ),
    );
    renderApp('/login');
    await requestCode();
    expect(await screen.findByText(/Wait 42 seconds/)).toBeTruthy();
    expect(
      (
        screen.getByRole('button', {
          name: /try again in 42 s/i,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it('says when AbotSari cannot be reached and never retries by itself', async () => {
    const calls = vi.fn();
    server.use(
      http.post(url('/admin/auth/login'), () => {
        calls();
        return HttpResponse.error();
      }),
    );
    renderApp('/login');
    await requestCode();
    expect(await screen.findByText(/Couldn't reach AbotSari/)).toBeTruthy();
    expect(calls).toHaveBeenCalledOnce();
  });

  it('shows a wrong code under the field and lets the admin try again', async () => {
    codeAccepted();
    verifyFails(CODE_INVALID);
    renderApp('/login');
    const user = await requestCode();
    await enterCode(user);
    expect(
      await screen.findByText(
        /The administrator login code is invalid\. After 5 wrong codes/,
      ),
    ).toBeTruthy();
    expect((screen.getByLabelText('Code') as HTMLInputElement).value).toBe('');
    expect(
      screen.getByRole('button', { name: /verify and open console/i }),
    ).toBeTruthy();
  });

  it.each([
    [CHALLENGE_EXPIRED, "This code can't be used anymore"],
    [CHALLENGE_OTHER_ADDRESS, 'This code only works where you asked for it'],
  ])('offers only "Start again" for %s', async (message, title) => {
    codeAccepted();
    verifyFails(message);
    renderApp('/login');
    const user = await requestCode('liza@abotsari.ph');
    await enterCode(user);
    expect(await screen.findByText(title)).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: /verify and open console/i }),
    ).toBeNull();

    await user.click(screen.getByRole('button', { name: /start again/i }));
    expect(
      ((await screen.findByLabelText('Email')) as HTMLInputElement).value,
    ).toBe('liza@abotsari.ph');
  });

  it('expires the code on screen when its ten minutes pass, without calling', async () => {
    server.use(
      http.post(url('/admin/auth/login'), () =>
        HttpResponse.json(
          { data: { ...challenge, expires_at: '2026-10-31T01:42:02+00:00' } },
          { status: 202 },
        ),
      ),
    );
    renderApp('/login');
    await requestCode();
    await screen.findByLabelText('Code');
    vi.setSystemTime(new Date('2026-10-31T01:43:00Z'));
    expect(
      await screen.findByText("This code can't be used anymore", undefined, {
        timeout: 2500,
      }),
    ).toBeTruthy();
    vi.setSystemTime(new Date('2026-10-31T01:42:00Z'));
  });

  it('sends a new code on request and says the old ones stop working', async () => {
    const issued = vi.fn();
    server.use(
      http.post(url('/admin/auth/login'), () => {
        issued();
        return HttpResponse.json({ data: challenge }, { status: 202 });
      }),
    );
    renderApp('/login');
    const user = await requestCode();
    await user.click(
      await screen.findByRole('button', { name: /send a new code/i }),
    );
    expect(await screen.findByText(/New code sent/)).toBeTruthy();
    expect(issued).toHaveBeenCalledTimes(2);
  });

  it('opens on "Your session ended" after an expired session', async () => {
    renderApp('/login?reason=expired');
    expect(
      await screen.findByRole('heading', { name: 'Your session ended' }),
    ).toBeTruthy();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /sign in again/i }));
    expect(await screen.findByLabelText('Email')).toBeTruthy();
  });

  it('explains revoked access and confirms a sign-out', async () => {
    const { unmount } = renderApp('/login?reason=revoked');
    expect(
      await screen.findByText(/administrator access isn't active/),
    ).toBeTruthy();
    unmount();
    renderApp('/login?reason=signed-out');
    expect(await screen.findByText(/You signed out/)).toBeTruthy();
  });

  it('sends an admin who is already signed in straight to the console', async () => {
    signIn();
    const { router } = renderApp('/login?redirect=%2F%3Fperiod%3D7d');
    await waitFor(() => expect(router.state.location.href).toBe('/?period=7d'));
    expect(
      within(
        await screen.findByRole('radiogroup', { name: 'Period' }),
      ).getByRole('radio', { name: '7 days' }),
    ).toBeTruthy();
  });
});
