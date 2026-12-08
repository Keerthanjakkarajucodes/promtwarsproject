import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { config } from './config.js';

/** Parses a service-account JSON given raw or base64-encoded. Never logs its contents. */
export function parseServiceAccount(raw: string): Record<string, string> {
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  return JSON.parse(text) as Record<string, string>;
}

let cached: App | null | undefined;

/** The shared Firebase Admin app (Firestore + Auth), or null when no service account is configured. */
export function adminApp(raw = config.firebaseServiceAccount): App | null {
  if (cached !== undefined) return cached;
  if (!raw) return (cached = null);
  const sa = parseServiceAccount(raw);
  cached = getApps()[0] ?? initializeApp({ credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key }) });
  return cached;
}
