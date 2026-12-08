import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config.js';
import type { User } from './domain/types.js';
import { HttpError } from './util.js';

export const PERSONAS: Record<string, User> = {
  aanya: { id: 'u_demo_aanya', name: 'Aanya S.', demo: true },
  ravi: { id: 'u_demo_ravi', name: 'Ravi K.', demo: true },
  meera: { id: 'u_demo_meera', name: 'Meera P.', demo: true },
};

function sign(payload: string): string {
  return crypto.createHmac('sha256', config.sessionSecret).update(payload).digest('base64url');
}

export function issueToken(user: User): string {
  const payload = Buffer.from(JSON.stringify(user)).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token: string): User | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const user = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as User;
    return typeof user.id === 'string' && typeof user.name === 'string' ? user : null;
  } catch {
    return null;
  }
}

export function newGuest(name?: string): User {
  const clean = (name ?? '').replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 30);
  return { id: `u_${crypto.randomBytes(8).toString('hex')}`, name: clean || `Guest ${crypto.randomInt(100, 999)}`, demo: false };
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: User;
  }
}

/** Reads the bearer token if present. */
export function authOptional(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? '';
  if (header.startsWith('Bearer ')) {
    const user = verifyToken(header.slice(7));
    if (user) req.user = user;
  }
  next();
}

export function requireUser(req: Request): User {
  if (!req.user) throw new HttpError(401, 'Please start a session first.', 'unauthenticated');
  return req.user;
}
