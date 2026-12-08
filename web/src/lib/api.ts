import type { AgentEvent, Category, InboxItem, Match, Meta, Notification, Report, ReportType, User, Verification } from './types';

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const TOKEN_KEY = 'trace.token';

export class ApiError extends Error {
  status: number;
  code: string;
  fields: { path: string; message: string }[];
  constructor(status: number, message: string, code = 'error', fields: { path: string; message: string }[] = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

let token: string | null = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
export const setToken = (t: string | null) => {
  token = t;
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
};
/** When signed in with Firebase, each request gets a fresh ID token (auto-refreshed by the SDK). */
type IdTokenProvider = () => Promise<string | null>;
let idTokenProvider: IdTokenProvider | null = null;
export const setIdTokenProvider = (fn: IdTokenProvider | null) => {
  idTokenProvider = fn;
};
export const hasToken = () => Boolean(token || idTokenProvider);

/** Listeners notified when a request is slow (e.g. the free-tier server waking up). */
type SlowListener = (slow: boolean) => void;
const slowListeners = new Set<SlowListener>();
export const onSlow = (fn: SlowListener) => {
  slowListeners.add(fn);
  return () => {
    slowListeners.delete(fn);
  };
};
let inflightSlow = 0;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  const bearer = idTokenProvider ? await idTokenProvider().catch(() => null) : token;
  if (bearer) headers.set('Authorization', `Bearer ${bearer}`);
  let flagged = false;
  const timer = setTimeout(() => {
    flagged = true;
    inflightSlow++;
    slowListeners.forEach((l) => l(true));
  }, 4000);
  try {
    const res = await fetch(`${API_URL}/api${path}`, { ...init, headers });
    const body = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) {
      const err = body?.error ?? {};
      throw new ApiError(res.status, err.message ?? 'Something went wrong.', err.code, err.fields);
    }
    return body as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(0, 'Can’t reach TRACE right now. Check your connection and try again.', 'network');
  } finally {
    clearTimeout(timer);
    if (flagged) {
      inflightSlow--;
      if (inflightSlow === 0) slowListeners.forEach((l) => l(false));
    }
  }
}

const post = <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

export interface ImagePayload { mime: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }
export interface NewReport {
  type: 'lost' | 'found'; category: string; title: string; description: string; placeId: string; zoneId: string; heldAt?: string; exactLocation?: string;
  timeFrom: string; timeTo: string; image?: ImagePayload; privateAnswers?: Record<string, string>;
  attributes?: { colour?: string; brand?: string; material?: string; marks?: string[]; summary?: string };
}

export const api = {
  session: (body: { persona?: string; name?: string }) => post<{ token: string; user: User }>('/session', body),
  me: () => request<{ user: User }>('/me'),
  meta: () => request<Meta>('/meta'),
  health: () => request<{ ok: boolean; ai: boolean; store: string }>('/health'),
  reports: (params: Record<string, string | undefined>) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
    return request<{ reports: Report[] }>(`/reports${qs ? `?${qs}` : ''}`);
  },
  myReports: () => request<{ reports: Report[] }>('/me/reports'),
  report: (id: string) => request<{ report: Report; isOwner: boolean; private?: { exactLocation?: string; answers: Record<string, string> }; leads: { match: Match; report: Report }[]; timeline: AgentEvent[] }>(`/reports/${id}`),
  intake: (body: { category: string; title: string; description: string; image?: ImagePayload }) => post<{ attributes: Report['attributes']; source: 'ai' | 'rules'; sensitive: boolean }>('/intake', body),
  createReport: (body: NewReport, force = false) => post<{ report: Report; matches: Match[] }>(`/reports${force ? '?force=1' : ''}`, body),
  closeReport: (id: string) => post<{ report: Report }>(`/reports/${id}/close`),
  inbox: () => request<{ items: InboxItem[] }>('/inbox'),
  match: (id: string) => request<{ match: Match; lost: Report; found: Report }>(`/matches/${id}`),
  claim: (matchId: string) => post<{ verification: Verification }>(`/matches/${matchId}/claim`),
  verification: (id: string) => request<{ verification: Verification; match: Match; found: Report; lost: Report; demoHints?: Record<string, string> }>(`/verifications/${id}`),
  answer: (id: string, answers: Record<string, string>) => post<{ verification: Verification }>(`/verifications/${id}/answers`, { answers }),
  decide: (id: string, decision: 'approve' | 'decline' | 'more_info', note?: string) => post<{ verification: Verification; match: Match }>(`/verifications/${id}/decision`, { decision, note }),
  claimFound: (reportId: string) => post<{ verification: Verification }>(`/reports/${reportId}/claim`),
  handoff: (matchId: string, body: { zoneId: string; method?: 'desk' | 'meet'; time: string; note?: string }) => post<{ match: Match }>(`/matches/${matchId}/handoff`, body),
  agreeHandoff: (matchId: string) => post<{ match: Match }>(`/matches/${matchId}/handoff/agree`),
  issueCode: (matchId: string) => post<{ code: string; expiresAt: string }>(`/matches/${matchId}/code`),
  verifyCode: (matchId: string, code: string) => post<{ match: Match }>(`/matches/${matchId}/code/verify`, { code }),
  requestReissue: (matchId: string) => post<{ match: Match }>(`/matches/${matchId}/code/reissue`),
  approveReissue: (matchId: string) => post<{ match: Match }>(`/matches/${matchId}/code/reissue/approve`),
  deskQueue: () => request<{ handovers: { matchId: string; code: string; title: string; point?: string; time: string; status: string; codeIssued: boolean; verified: boolean }[] }>('/desk'),
  deskVerify: (code: string) => post<{ matchId: string; status: string }>('/desk/verify', { code }),
  confirm: (matchId: string) => post<{ match: Match }>(`/matches/${matchId}/confirm`),
  notifications: () => request<{ notifications: Notification[] }>('/notifications'),
  markRead: () => post<{ ok: true }>('/notifications/read'),
  chat: (messages: { role: 'user' | 'assistant'; text: string }[]) => post<ChatReply>('/chat', { messages }),
};

export interface ChatReportCard { id: string; type: ReportType; category: Category; title: string; summary: string; area: string; reportedOn: string; sample: boolean }
export interface ChatReply {
  answer: string;
  mode: 'ai' | 'fallback';
  sources: { id: string; question: string; link?: { label: string; to: string } }[];
  reports: ChatReportCard[];
  search?: { category: Category; type?: ReportType; total: number };
}

export const imageUrl = (id?: string) => (id ? `${API_URL}/api/images/${id}` : undefined);
