import crypto from 'node:crypto';

function list(value: string | undefined): string[] {
  return (value ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

const isProd = process.env.NODE_ENV === 'production';

export const config = {
  port: Number(process.env.PORT ?? 8787),
  isProd,
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-3.8-flash',
  geminiFallbackModel: process.env.GEMINI_FALLBACK_MODEL ?? 'gemini-3.5-flash-lite',
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS ?? 12000),
  /** JSON (raw or base64) for a Firebase service account. When absent, an in-memory store with demo data is used. */
  firebaseServiceAccount: process.env.FIREBASE_SERVICE_ACCOUNT ?? '',
  /** Allowed browser origins. Defaults to the production web app and local development. */
  corsOrigins: list(process.env.CORS_ORIGINS).length ? list(process.env.CORS_ORIGINS) : ['https://promtwarsproject.vercel.app', 'http://localhost:5173', 'http://localhost:4173'],
  sessionSecret: process.env.SESSION_SECRET || (isProd ? '' : 'dev-only-secret') || crypto.randomBytes(32).toString('hex'),
};

export const aiEnabled = () => config.geminiApiKey.length > 0;
