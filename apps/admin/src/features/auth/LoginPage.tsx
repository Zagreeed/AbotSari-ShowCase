import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ClockIcon,
  ShieldCheckIcon,
  WarningCircleIcon,
  WifiSlashIcon,
} from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { cx } from '@/lib/cx';
import { Brand } from '@/components/kit';
import { ApiError, NETWORK_MESSAGE } from '@/lib/api-error';
import { formatTime } from '@/lib/format';
import { safeRedirect } from '@/lib/redirect';
import type { SessionEndReason } from '@/lib/session';
import { setSession } from '@/lib/token';

import { meQuery, requestCode, verifyCode } from './api';
import { deviceName } from './device-name';
import { classifyVerifyError, type VerifyFailure } from './messages';

const emailSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your administrator email.')
    .email('Enter a full email address, like name@abotsari.ph.'),
});

type Challenge = { email: string; challengeId: string; expiresAt: string };

/** Ticks once a second while `active`, so countdowns and expiry re-render. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [active]);
  return now;
}

/** Seconds left on a 429: Retry-After when the browser can read it, a minute otherwise. */
const throttleUntil = (error: ApiError) =>
  Date.now() + (error.retryAfter ?? 60) * 1000;

export function LoginPage({
  reason,
  redirect,
}: {
  reason?: SessionEndReason;
  redirect?: string;
}) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [lastEmail, setLastEmail] = useState('');
  const [ended, setEnded] = useState(reason === 'expired');
  const step = ended ? 0 : challenge ? 2 : 1;

  return (
    <div className="auth">
      <section className="l">
        <div>
          <div className="awning" aria-hidden="true" />
          <div className="mt-6">
            <Brand />
          </div>
        </div>
        <div className="grid gap-4">
          <h1 className="hero">Every store on the route, in one place.</h1>
          <p className="text-sub max-w-[44ch] text-base leading-6">
            Approve new stores, look after stores and shoppers, and see how the
            network is doing.
          </p>
        </div>
        <ol className="steps" aria-label="Sign-in steps">
          {[
            ['Email', 'Your administrator email'],
            ['Code', 'A 6-digit code sent to that email'],
            ['Console', 'Overview opens: the whole network at a glance'],
          ].map(([title, detail], index) => (
            <li
              key={title}
              aria-current={index + 1 === step ? 'step' : undefined}
            >
              <span
                className={cx(
                  'dot',
                  index + 1 < step && 'ok',
                  index + 1 === step && 'on',
                )}
                aria-hidden="true"
              />
              <div>
                <b>{title}</b>
                <br />
                <small className="text-sub">{detail}</small>
              </div>
            </li>
          ))}
        </ol>
        <div className="border-hair text-sub grid gap-2.5 border-t pt-4">
          <span className="tick">
            <ClockIcon size={18} aria-hidden="true" />
            Sessions end after 8 hours
          </span>
          <span className="tick">
            <ShieldCheckIcon size={18} aria-hidden="true" />
            Every action is written to the audit log
          </span>
        </div>
      </section>
      <section className="r">
        {ended ? (
          <SessionEnded onContinue={() => setEnded(false)} />
        ) : challenge ? (
          <CodeStep
            challenge={challenge}
            redirect={redirect}
            onRestart={() => {
              setLastEmail(challenge.email);
              setChallenge(null);
            }}
            onNewChallenge={setChallenge}
          />
        ) : (
          <EmailStep
            reason={reason}
            initialEmail={lastEmail}
            onSent={setChallenge}
          />
        )}
      </section>
    </div>
  );
}

function SessionEnded({ onContinue }: { onContinue: () => void }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="form">
      <div>
        <span className="disc hold mb-3" aria-hidden="true">
          <ClockIcon size={22} weight="duotone" />
        </span>
        <h2 ref={ref} tabIndex={-1}>
          Your session ended
        </h2>
        <p className="text-sub mt-1">
          Administrator sessions last 8 hours. Sign in again to pick up where
          you left off.
        </p>
      </div>
      <div className="notice n-neu">
        <ShieldCheckIcon size={18} aria-hidden="true" />
        <p>
          Anything you didn&apos;t submit wasn&apos;t saved. Decisions you made
          before the session ended are in the audit log.
        </p>
      </div>
      <button type="button" className="btn pri full" onClick={onContinue}>
        Sign in again
        <ArrowRightIcon size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

function ThrottleNotice({
  seconds,
  what,
}: {
  seconds: number;
  what: 'sign-in' | 'code';
}) {
  return (
    <div className="notice n-warn" role="alert">
      <ClockIcon size={18} aria-hidden="true" />
      <div>
        <b>
          {what === 'sign-in'
            ? 'Too many sign-in attempts'
            : 'Too many code attempts'}
        </b>
        <p>
          Wait {seconds} {seconds === 1 ? 'second' : 'seconds'}, then try again.
          This protects administrator accounts from guessing.
        </p>
      </div>
    </div>
  );
}

function NetworkNotice() {
  return (
    <div className="notice n-bad" role="alert">
      <WifiSlashIcon size={18} aria-hidden="true" />
      <div>
        <b>No answer from AbotSari</b>
        <p>{NETWORK_MESSAGE}</p>
      </div>
    </div>
  );
}

function EmailStep({
  reason,
  initialEmail,
  onSent,
}: {
  reason?: SessionEndReason;
  initialEmail: string;
  onSent: (challenge: Challenge) => void;
}) {
  const id = useId();
  const [throttledUntil, setThrottledUntil] = useState(0);
  const now = useNow(throttledUntil > 0);
  const waiting = Math.max(0, Math.ceil((throttledUntil - now) / 1000));
  const form = useForm({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: initialEmail },
  });
  const send = useMutation({
    mutationFn: (email: string) => requestCode(email),
    onSuccess: (data, email) =>
      onSent({
        email,
        challengeId: data.challenge_id,
        expiresAt: data.expires_at,
      }),
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      if (error.status === 422)
        form.setError('email', {
          message: error.field('email') ?? error.message,
        });
      if (error.status === 429) setThrottledUntil(throttleUntil(error));
    },
  });
  const error = send.error instanceof ApiError ? send.error : null;
  const fieldError = form.formState.errors.email?.message;

  return (
    <form
      className="form"
      aria-labelledby={`${id}-h`}
      noValidate
      onSubmit={form.handleSubmit(({ email }) =>
        send.mutate(email.toLowerCase()),
      )}
    >
      <div>
        <h2 id={`${id}-h`}>Sign in</h2>
        <p className="text-sub mt-1">
          Enter your administrator email. We&apos;ll send you a 6-digit code.
        </p>
      </div>
      {reason === 'signed-out' && !send.isPending && !error && (
        <div className="notice n-ok" role="status">
          <ShieldCheckIcon size={18} aria-hidden="true" />
          <p>You signed out. Your session token was deleted.</p>
        </div>
      )}
      {reason === 'revoked' && (
        <div className="notice n-neu" role="alert">
          <WarningCircleIcon size={18} aria-hidden="true" />
          <div>
            <b>Your administrator access isn&apos;t active</b>
            <p>
              The console stopped accepting this account. Ask the project lead
              if you still need access.
            </p>
          </div>
        </div>
      )}
      {error?.status === 429 && waiting > 0 && (
        <ThrottleNotice seconds={waiting} what="sign-in" />
      )}
      {error && (error.status === 0 || error.status >= 500) && (
        <NetworkNotice />
      )}
      <div className="fld">
        <label htmlFor={`${id}-email`}>Email</label>
        <input
          id={`${id}-email`}
          className="inp"
          type="email"
          autoComplete="username"
          inputMode="email"
          autoFocus
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? `${id}-err` : undefined}
          {...form.register('email')}
        />
        {fieldError && (
          <p id={`${id}-err`} className="ferr" role="alert">
            <WarningCircleIcon size={16} aria-hidden="true" />
            {fieldError}
          </p>
        )}
      </div>
      <button
        type="submit"
        className={cx('btn pri full', send.isPending && 'busy')}
        disabled={send.isPending || waiting > 0}
      >
        {send.isPending
          ? 'Sending'
          : waiting > 0
            ? `Try again in ${waiting} s`
            : 'Send code'}
        {!send.isPending && waiting === 0 && (
          <ArrowRightIcon size={18} aria-hidden="true" />
        )}
      </button>
      <p className="help">
        Administrator accounts are set up by the project lead. There is no
        password and no self sign-up.
      </p>
    </form>
  );
}

function CodeStep({
  challenge,
  redirect,
  onRestart,
  onNewChallenge,
}: {
  challenge: Challenge;
  redirect?: string;
  onRestart: () => void;
  onNewChallenge: (challenge: Challenge) => void;
}) {
  const id = useId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<{
    kind: VerifyFailure;
    message: string;
  } | null>(null);
  const [throttledUntil, setThrottledUntil] = useState(0);
  const [resent, setResent] = useState(false);
  const now = useNow(true);
  const waiting = Math.max(0, Math.ceil((throttledUntil - now) / 1000));
  const timedOut = Date.parse(challenge.expiresAt) <= now;
  const dead =
    timedOut ||
    failure?.kind === 'expired' ||
    failure?.kind === 'other-address';
  const inputRef = useRef<HTMLInputElement>(null);

  const verify = useMutation({
    mutationFn: () => verifyCode(challenge.challengeId, code, deviceName()),
    onMutate: () => setFailure(null),
    onSuccess: ({ user, token, expiresAt }) => {
      setSession({ token, expiresAt });
      queryClient.setQueryData(meQuery.queryKey, user);
      void navigate({ href: safeRedirect(redirect), replace: true });
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      if (error.status === 422) {
        const message = error.field('otp') ?? error.message;
        setFailure({ kind: classifyVerifyError(message), message });
        setCode('');
        inputRef.current?.focus();
      }
      if (error.status === 429) setThrottledUntil(throttleUntil(error));
    },
  });
  const resend = useMutation({
    mutationFn: () => requestCode(challenge.email),
    onSuccess: (data) => {
      setFailure(null);
      setCode('');
      setResent(true);
      onNewChallenge({
        email: challenge.email,
        challengeId: data.challenge_id,
        expiresAt: data.expires_at,
      });
      inputRef.current?.focus();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 429)
        setThrottledUntil(throttleUntil(error));
    },
  });
  const verifyError = verify.error instanceof ApiError ? verify.error : null;
  const resendError = resend.error instanceof ApiError ? resend.error : null;
  const networkDown = [verifyError, resendError].some(
    (e) => e && (e.status === 0 || e.status >= 500),
  );
  const fieldError =
    !dead && failure?.kind === 'invalid' ? failure.message : null;
  const digits = Array.from({ length: 6 }, (_, i) => code[i] ?? '');

  return (
    <form
      className="form"
      aria-labelledby={`${id}-h`}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length === 6 && !dead && waiting === 0) verify.mutate();
      }}
    >
      <button
        type="button"
        className="btn ghost sm justify-self-start px-0!"
        onClick={onRestart}
      >
        <ArrowLeftIcon size={16} aria-hidden="true" />
        Use a different email
      </button>
      <div>
        <h2 id={`${id}-h`}>Enter your code</h2>
        <p className="text-sub mt-1" role="status">
          If <b className="text-ink">{challenge.email}</b> belongs to an
          administrator, a code is on its way. It works until{' '}
          {formatTime(challenge.expiresAt)}.
        </p>
      </div>
      {resent && !dead && !resendError && (
        <div className="notice n-ok" role="status">
          <ShieldCheckIcon size={18} aria-hidden="true" />
          <p>New code sent. Codes from earlier emails no longer work.</p>
        </div>
      )}
      {dead && (
        <div className="notice n-bad" role="alert">
          <WarningCircleIcon size={18} aria-hidden="true" />
          <div>
            <b>
              {failure?.kind === 'other-address'
                ? 'This code only works where you asked for it'
                : "This code can't be used anymore"}
            </b>
            <p>
              {failure?.message ??
                'This administrator login challenge is invalid or expired.'}{' '}
              {failure?.kind === 'other-address'
                ? 'Your network address changed since you asked for the code. Start again to get a new one.'
                : 'Start again to get a new code.'}
            </p>
          </div>
        </div>
      )}
      {waiting > 0 && <ThrottleNotice seconds={waiting} what="code" />}
      {networkDown && <NetworkNotice />}
      <div className="fld">
        <label className="lab" htmlFor={`${id}-otp`}>
          Code
        </label>
        <div className={cx('otp', fieldError && 'err')}>
          <input
            ref={inputRef}
            id={`${id}-otp`}
            value={code}
            onChange={(event) =>
              setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
            }
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            autoFocus
            disabled={dead || verify.isPending}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={`${id}-hint`}
          />
          {digits.map((digit, index) => (
            <span
              key={index}
              className={index === Math.min(code.length, 5) ? 'foc' : ''}
              aria-hidden="true"
            >
              {digit}
            </span>
          ))}
        </div>
        {fieldError ? (
          <p id={`${id}-hint`} className="ferr" role="alert">
            <WarningCircleIcon size={16} aria-hidden="true" />
            {fieldError} After 5 wrong codes you&apos;ll need to start again.
          </p>
        ) : (
          <p id={`${id}-hint`} className="help">
            Codes are single-use and only work from the device and network that
            asked for them.
          </p>
        )}
      </div>
      {dead ? (
        <button type="button" className="btn pri full" onClick={onRestart}>
          Start again
          <ArrowRightIcon size={18} aria-hidden="true" />
        </button>
      ) : (
        <button
          type="submit"
          className={cx('btn pri full', verify.isPending && 'busy')}
          disabled={code.length < 6 || verify.isPending || waiting > 0}
        >
          {verify.isPending ? 'Checking' : 'Verify and open console'}
          {!verify.isPending && <ArrowRightIcon size={18} aria-hidden="true" />}
        </button>
      )}
      {!dead && (
        <button
          type="button"
          className={cx(
            'btn ghost sm justify-self-center',
            resend.isPending && 'busy',
          )}
          onClick={() => resend.mutate()}
          disabled={resend.isPending || waiting > 0}
        >
          {resend.isPending ? 'Sending' : 'Send a new code'}
        </button>
      )}
    </form>
  );
}
