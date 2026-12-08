import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, hasToken, onSlow, setIdTokenProvider, setToken } from './api';
import { authConfigured, currentFirebaseUser, signInWithEmail, signOutFirebase, signUpWithEmail } from './firebase';
import type { Meta, User } from './types';

export type ToastKind = 'info' | 'success' | 'error';
interface Toast { id: number; kind: ToastKind; message: string }

interface AppState {
  user: User | null;
  meta: Meta | null;
  ready: boolean;
  bootError: string | null;
  unread: number;
  waking: boolean;
  reduceMotion: boolean;
  setReduceMotion: (v: boolean) => void;
  refreshUnread: () => void;
  switchPersona: (persona: 'aanya' | 'ravi' | 'meera' | 'desk' | 'guest') => Promise<void>;
  accountsEnabled: boolean;
  signIn: (email: string, password: string) => Promise<User>;
  signUp: (name: string, email: string, password: string) => Promise<User>;
  signOut: () => Promise<void>;
  toast: (message: string, kind?: ToastKind) => void;
  toasts: Toast[];
  dismissToast: (id: number) => void;
  retryBoot: () => void;
}

const Ctx = createContext<AppState | null>(null);

const MOTION_KEY = 'trace.reduceMotion';
/** Set while a Firebase account is signed in, so the SDK is only loaded for people who use accounts. */
const ACCOUNT_KEY = 'trace.account';

/** Points the API client at a Firebase user and returns the backend's view of that account. */
async function adoptFirebaseUser(fbUser: { getIdToken: () => Promise<string> }): Promise<User> {
  setIdTokenProvider(() => fbUser.getIdToken());
  try {
    const { user } = await api.me();
    if (user.kind !== 'account') throw new ApiError(401, 'Account not recognised.');
    localStorage.setItem(ACCOUNT_KEY, '1');
    return user;
  } catch (err) {
    setIdTokenProvider(null);
    throw err;
  }
}
const systemReduce = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const [waking, setWaking] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [bootKey, setBootKey] = useState(0);
  const [reduceMotion, setReduceMotionState] = useState<boolean>(() => {
    const saved = localStorage.getItem(MOTION_KEY);
    return saved === null ? Boolean(systemReduce()) : saved === '1';
  });
  const toastId = useRef(0);

  const setReduceMotion = useCallback((v: boolean) => {
    localStorage.setItem(MOTION_KEY, v ? '1' : '0');
    setReduceMotionState(v);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduceMotion);
  }, [reduceMotion]);

  useEffect(() => onSlow(setWaking), []);

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { id, kind, message }]);
    if (kind !== 'error') setTimeout(() => dismissToast(id), 5000);
  }, [dismissToast]);

  const refreshUnread = useCallback(() => {
    if (!hasToken()) return;
    api.notifications().then((r) => setUnread(r.notifications.filter((n) => !n.read).length)).catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      setBootError(null);
      try {
        const metaRes = await api.meta();
        if (cancelled) return;
        setMeta(metaRes);
        let me: User | null = null;
        if (authConfigured && localStorage.getItem(ACCOUNT_KEY)) {
          const fbUser = await currentFirebaseUser().catch(() => null);
          if (fbUser) me = await adoptFirebaseUser(fbUser).catch(() => null);
          if (!me) localStorage.removeItem(ACCOUNT_KEY);
        }
        if (!me && hasToken()) me = await api.me().then((r) => r.user).catch(() => null);
        if (!me) {
          const s = await api.session({});
          setToken(s.token);
          me = s.user;
        }
        if (!cancelled) setUser(me);
      } catch (err) {
        if (!cancelled) setBootError(err instanceof ApiError ? err.message : 'Could not start TRACE.');
      } finally {
        if (!cancelled) setReady(true);
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, [bootKey]);

  useEffect(() => {
    if (!user) return;
    refreshUnread();
    // Poll only while the tab is visible, and catch up as soon as it becomes visible again.
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') refreshUnread();
    }, 15000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshUnread();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user, refreshUnread]);

  /** Leaves any Firebase account so a demo person or guest is never mixed up with a real account. */
  const leaveAccount = useCallback(async () => {
    setIdTokenProvider(null);
    localStorage.removeItem(ACCOUNT_KEY);
    await signOutFirebase().catch(() => undefined);
  }, []);

  const switchPersona = useCallback(async (persona: 'aanya' | 'ravi' | 'meera' | 'desk' | 'guest') => {
    const wasAccount = user?.kind === 'account';
    await leaveAccount();
    const s = await api.session(persona === 'guest' ? {} : { persona });
    setToken(s.token);
    setUser(s.user);
    setUnread(0);
    const who = persona === 'guest' ? 'a guest (browsing only)' : `demo person ${s.user.name.replace(/\.$/, '')}`;
    toast(`${wasAccount ? 'Signed out. ' : ''}You’re now using TRACE as ${who}.`, 'info');
  }, [toast, leaveAccount, user?.kind]);

  const finishSignIn = useCallback(async (fbUser: { getIdToken: () => Promise<string> }) => {
    let me: User;
    try {
      me = await adoptFirebaseUser(fbUser);
    } catch (err) {
      await signOutFirebase().catch(() => undefined);
      throw Object.assign(new Error('auth/backend-unverified'), { code: err instanceof ApiError && err.status === 0 ? 'auth/network-request-failed' : 'auth/backend-unverified' });
    }
    setToken(null);
    setUser(me);
    setUnread(0);
    return me;
  }, []);

  const signIn = useCallback(async (email: string, password: string) => finishSignIn(await signInWithEmail(email, password)), [finishSignIn]);
  const signUp = useCallback(async (name: string, email: string, password: string) => finishSignIn(await signUpWithEmail(name, email, password)), [finishSignIn]);

  const signOut = useCallback(async () => {
    await leaveAccount();
    const s = await api.session({});
    setToken(s.token);
    setUser(s.user);
    setUnread(0);
    toast('You’re signed out.', 'info');
  }, [leaveAccount, toast]);

  const value = useMemo<AppState>(() => ({
    user, meta, ready, bootError, unread, waking, reduceMotion, setReduceMotion, refreshUnread, switchPersona, toast, toasts, dismissToast,
    accountsEnabled: authConfigured, signIn, signUp, signOut,
    retryBoot: () => setBootKey((k) => k + 1),
  }), [user, meta, ready, bootError, unread, waking, reduceMotion, setReduceMotion, refreshUnread, switchPersona, toast, toasts, dismissToast, signIn, signUp, signOut]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}
