import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getAuth } from 'firebase-admin/auth';
import { config } from './config.js';
import type { User, UserKind } from './domain/types.js';
import { adminApp } from './firebase.js';
import { HttpError } from './util.js';

export const PERSONAS: Record<string, User> = {
  aanya: { id: 'u_demo_aanya', name: 'Aanya S.', demo: true, kind: 'demo' },
  ravi: { id: 'u_demo_ravi', name: 'Ravi K.', demo: true, kind: 'demo' },
  meera: { id: 'u_demo_meera', name: 'Meera P.', demo: true, kind: 'demo' },
  desk: { id: 'u_demo_desk', name: 'Help Desk (demo)', demo: true, kind: 'demo' },
};

/** What we keep from a verified Firebase ID token. */
export interface VerifiedIdentity { uid: string; email?: string; name?: string; emailVerified?: boolean; authTime?: number }
/** Verifies a Firebase ID token; returns null when it is invalid, expired or revoked. Injectable for tests. */
export type IdTokenVerifier = (idToken: string) => Promise<VerifiedIdentity | null>;

export const firebaseVerifier: IdTokenVerifier = async (idToken) => {
  const app = adminApp();
  if (!app) return null;
  try {
    const t = await getAuth(app).verifyIdToken(idToken);
    return { uid: t.uid, email: t.email, name: typeof t.name === 'string' ? t.name : undefined, emailVerified: t.email_verified, authTime: t.auth_time };
  } catch {
    return null; // never log the token
  }
};

/** Public display name: first name plus last initial, so full names are not exposed on public reports. */
export function publicName(name: string | undefined, email: string | undefined): string {
  const clean = (name ?? '').replace(/[^\p{L}\p{N} .'-]/gu, '').trim();
  if (clean) {
    const [first, ...rest] = clean.split(/\s+/);
    const last = rest.at(-1);
    return `${first.slice(0, 24)}${last ? ` ${last[0].toUpperCase()}.` : ''}`;
  }
  const local = (email ?? '').split('@')[0].replace(/[^\p{L}\p{N}]/gu, '').slice(0, 16);
  return local ? local[0].toUpperCase() + local.slice(1) : 'TRACE member';
}

export function accountUser(id: VerifiedIdentity): User {
  return { id: `fb_${id.uid}`, name: publicName(id.name, id.email), demo: false, kind: 'account', email: id.email, authTime: id.authTime };
}

export function kindOf(user: User): UserKind {
  if (user.kind) return user.kind;
  return user.demo ? 'demo' : 'guest';
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', config.sessionSecret).update(payload).digest('base64url');
}

/** Signed session tokens are only issued for demo personas and read-only guests, never for real accounts. */
export function issueToken(user: User): string {
  const payload = Buffer.from(JSON.stringify({ id: user.id, name: user.name, demo: user.demo, kind: kindOf(user) })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token: string): User | null {
  const [payload, sig, extra] = token.split('.');
  if (!payload || !sig || extra !== undefined) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const user = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as User;
    if (typeof user.id !== 'string' || typeof user.name !== 'string') return null;
    // A signed session can never claim to be a Firebase account.
    if (user.id.startsWith('fb_') || user.kind === 'account') return null;
    return { ...user, kind: kindOf(user) };
  } catch {
    return null;
  }
}

export function newGuest(name?: string): User {
  const clean = (name ?? '').replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 30);
  return { id: `u_${crypto.randomBytes(8).toString('hex')}`, name: clean || `Guest ${crypto.randomInt(100, 999)}`, demo: false, kind: 'guest' };
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: User;
  }
}

/** Reads the bearer token if present: a Firebase ID token (JWT, 3 parts) or a signed demo/guest session (2 parts). */
export function authMiddleware(verifyIdToken: IdTokenVerifier) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? '';
    if (!header.startsWith('Bearer ')) return next();
    const token = header.slice(7).trim();
    if (token.length > 4096) return next();
    if (token.split('.').length === 3) {
      verifyIdToken(token)
        .then((identity) => {
          if (identity) req.user = accountUser(identity);
          next();
        })
        .catch(() => next());
      return;
    }
    const user = verifyToken(token);
    if (user) req.user = user;
    next();
  };
}

export function requireUser(req: Request): User {
  if (!req.user) throw new HttpError(401, 'Please sign in first.', 'unauthenticated');
  return req.user;
}

/** Creating or changing data needs a real account or a labelled demo persona; anonymous guests can only browse. */
export function requireWriter(req: Request): User {
  const user = requireUser(req);
  if (kindOf(user) === 'guest') throw new HttpError(403, 'Sign in or create an account to do this. You can also try the labelled demo.', 'sign_in_required');
  return user;
}
