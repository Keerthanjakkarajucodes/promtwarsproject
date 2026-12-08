import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, hasToken, onSlow, setToken } from './api';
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
  switchPersona: (persona: 'aanya' | 'ravi' | 'meera' | 'guest') => Promise<void>;
  toast: (message: string, kind?: ToastKind) => void;
  toasts: Toast[];
  dismissToast: (id: number) => void;
  retryBoot: () => void;
}

const Ctx = createContext<AppState | null>(null);

const MOTION_KEY = 'trace.reduceMotion';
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
        if (hasToken()) me = await api.me().then((r) => r.user).catch(() => null);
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
    const t = setInterval(refreshUnread, 15000);
    return () => clearInterval(t);
  }, [user, refreshUnread]);

  const switchPersona = useCallback(async (persona: 'aanya' | 'ravi' | 'meera' | 'guest') => {
    const s = await api.session(persona === 'guest' ? {} : { persona });
    setToken(s.token);
    setUser(s.user);
    setUnread(0);
    toast(`You’re now using TRACE as ${s.user.name.replace(/\.$/, '')}.`, 'info');
  }, [toast]);

  const value = useMemo<AppState>(() => ({
    user, meta, ready, bootError, unread, waking, reduceMotion, setReduceMotion, refreshUnread, switchPersona, toast, toasts, dismissToast,
    retryBoot: () => setBootKey((k) => k + 1),
  }), [user, meta, ready, bootError, unread, waking, reduceMotion, setReduceMotion, refreshUnread, switchPersona, toast, toasts, dismissToast]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}
