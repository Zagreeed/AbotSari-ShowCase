import { clearDrafts } from '@/features/booking/draft-memory';
import { clearInMemoryOperations } from '@/features/booking/recovery';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { clearAuthToken, getAuthToken, setAuthToken } from '@/lib/auth-token';
import {
  authApi,
  AuthApiError,
  authError,
  type Account,
  type AuthResponse,
  ROLE_MISMATCH,
} from './auth-api';
import { actorFromRole, authActorConfig } from './auth-config';
import type { AuthActor, SignInValues, SignUpValues } from './auth-types';
type Phase = 'restoring' | 'signed-out' | 'signed-in' | 'error';
const accountKey = ['auth', 'account'] as const;
type Session = {
  phase: Phase;
  user: Account | undefined;
  actor: AuthActor | undefined;
  notice: string | undefined;
  resendAt: number;
  signIn: (actor: AuthActor, values: SignInValues) => Promise<void>;
  register: (actor: AuthActor, values: SignUpValues) => Promise<void>;
  verify: (code: string) => Promise<void>;
  resend: () => Promise<boolean>;
  logout: (options?: LogoutOptions) => Promise<void>;
  restore: () => Promise<void>;
};
/**
 * `revoked`: the server already ended every session (logout-all, deactivate), so there is nothing
 * to revoke. `welcome`: forget the actor, so the app opens on Welcome rather than this role's sign
 * in. `notice` is shown there instead of the default.
 */
type LogoutOptions = { revoked?: boolean; welcome?: boolean; notice?: string };
const SessionContext = createContext<Session | null>(null);
export function SessionProvider({ children }: PropsWithChildren) {
  const client = useQueryClient();
  const { data: user } = useQuery<Account>({
    queryKey: accountKey,
    enabled: false,
    queryFn: skipToken,
    retry: false,
  });
  const [phase, setPhase] = useState<Phase>('restoring');
  const [actor, setActor] = useState<AuthActor>();
  const [notice, setNotice] = useState<string>();
  const [resendAt, setResendAt] = useState(0);
  const token = useRef<string | null>(null);
  const generation = useRef(0);
  const busy = useRef(false);
  const storage = useRef<Promise<unknown>>(Promise.resolve());
  const persist = useCallback((operation: () => Promise<void>) => {
    const next = storage.current.catch(() => undefined).then(operation);
    storage.current = next;
    return next;
  }, []);
  const logout = useCallback(
    async (options: LogoutOptions = {}) => {
      const current = options.revoked ? null : token.current;
      const version = ++generation.current;
      busy.current = true;
      setPhase('restoring');
      setNotice(undefined);
      await client.cancelQueries();
      client.clear();
      clearDrafts();
      clearInMemoryOperations();
      let revocationFailed = false;
      const revocation = current
        ? authApi.logout(current).catch((error) => {
            revocationFailed = !(
              error instanceof AuthApiError && error.status === 401
            );
          })
        : Promise.resolve();
      try {
        await persist(clearAuthToken);
        token.current = null;
        await revocation;
        if (version !== generation.current) return;
        setResendAt(0);
        if (options.welcome) setActor(undefined);
        setNotice(
          revocationFailed
            ? 'You’re signed out on this phone, but we couldn’t reach AbotSari to confirm it.'
            : options.notice,
        );
        setPhase('signed-out');
      } catch {
        await revocation;
        if (version !== generation.current) return;
        setNotice(
          'We could not remove the saved session. Retry sign-out to finish securely.',
        );
        setPhase('error');
      } finally {
        if (version === generation.current) busy.current = false;
      }
    },
    [client, persist],
  );
  const restore = useCallback(async () => {
    const version = ++generation.current;
    try {
      await storage.current.catch(() => undefined);
      if (version !== generation.current) return;
      setPhase('restoring');
      setNotice(undefined);
      const saved = await getAuthToken();
      if (version !== generation.current) return;
      token.current = saved;
      if (!saved) {
        client.removeQueries({ queryKey: accountKey });
        setPhase('signed-out');
        return;
      }
      const account = await authApi.me(saved);
      if (version !== generation.current) return;
      if (!account.is_active)
        throw new AuthApiError('This account is inactive.', 403);
      setActor(actorFromRole(account.role));
      client.setQueryData(accountKey, account);
      setPhase('signed-in');
    } catch (error) {
      if (version !== generation.current) return;
      if (
        error instanceof AuthApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        await logout();
        return;
      }
      setNotice(
        error instanceof AuthApiError
          ? error.message
          : 'Your saved session could not be restored. Retry or sign out.',
      );
      setPhase('error');
    }
  }, [client, logout]);
  const invalidate = useCallback(() => {
    generation.current++;
  }, []);
  useEffect(() => {
    // Defer storage bootstrap until after mount; cancel it if this provider leaves.
    const bootstrap = setTimeout(() => void restore(), 0);
    return () => {
      clearTimeout(bootstrap);
      invalidate();
    };
  }, [restore, invalidate]);
  const accept = async (
    result: AuthResponse,
    version: number,
    expected: AuthActor,
  ) => {
    if (version !== generation.current) {
      void authApi.logout(result.token).catch(() => undefined);
      return;
    }
    let nextActor: AuthActor;
    try {
      nextActor = actorFromRole(result.data.role);
    } catch {
      void authApi.logout(result.token).catch(() => undefined);
      throw new AuthApiError('This account cannot use the mobile app.', 403);
    }
    // The server already refuses the other role's account; this catches a server that doesn't.
    if (nextActor !== expected) {
      void authApi.logout(result.token).catch(() => undefined);
      throw new AuthApiError(
        authActorConfig[expected].roleMismatch,
        403,
        {},
        ROLE_MISMATCH,
      );
    }
    if (!result.data.is_active)
      throw new AuthApiError('This account is inactive.', 403);
    try {
      await persist(() => setAuthToken(result.token));
    } catch (error) {
      void authApi.logout(result.token).catch(() => undefined);
      throw error;
    }
    if (version !== generation.current) {
      void authApi.logout(result.token).catch(() => undefined);
      return;
    }
    token.current = result.token;
    setActor(nextActor);
    setNotice(undefined);
    client.setQueryData(accountKey, result.data);
    setPhase('signed-in');
  };
  const authenticate = async (
    actor: AuthActor,
    request: () => Promise<AuthResponse>,
    registration = false,
  ) => {
    if (busy.current) return;
    busy.current = true;
    const version = generation.current;
    try {
      const result = await request();
      await accept(result, version, actor);
      if (registration && version === generation.current)
        setResendAt(Date.now() + 60000);
    } finally {
      if (version === generation.current) busy.current = false;
    }
  };
  const verify = async (code: string) => {
    if (busy.current || !token.current) return;
    busy.current = true;
    const version = generation.current;
    const current = token.current;
    try {
      let account: Account;
      try {
        account = await authApi.verify(current, code);
      } catch (error) {
        const failure = authError(error);
        if (
          failure.status === 0 ||
          failure.code === 'VERIFICATION_CODE_EXPIRED'
        ) {
          // A previous request may have succeeded and consumed the code.
          account = await authApi.me(current);
          if (!account.email_verified) throw error;
        } else throw error;
      }
      if (version === generation.current)
        client.setQueryData(accountKey, account);
    } catch (error) {
      if (
        error instanceof AuthApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        await logout();
        return;
      }
      throw error;
    } finally {
      if (version === generation.current) busy.current = false;
    }
  };
  const resend = async () => {
    if (busy.current || !token.current || Date.now() < resendAt) return false;
    busy.current = true;
    const version = generation.current;
    try {
      await authApi.resend(token.current);
      if (version !== generation.current) return false;
      setResendAt(Date.now() + 60000);
      return true;
    } catch (error) {
      const failure = authError(error);
      if (version === generation.current && failure.status === 429)
        setResendAt(Date.now() + Math.max(60, failure.retryAfter) * 1000);
      if (failure.status === 401 || failure.status === 403) {
        await logout();
        return false;
      }
      throw error;
    } finally {
      if (version === generation.current) busy.current = false;
    }
  };
  return (
    <SessionContext.Provider
      value={{
        phase,
        user,
        actor,
        notice,
        resendAt,
        restore,
        logout,
        signIn: (role, values) =>
          authenticate(role, () => authApi.login(role, values)),
        register: (role, values) =>
          authenticate(role, () => authApi.register(role, values), true),
        verify,
        resend,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}
export function useSession() {
  const session = useContext(SessionContext);
  if (!session)
    throw new Error('useSession must be used within SessionProvider');
  return session;
}
