import express from 'express';
import { createApp } from './createApp.js';
import { aiEnabled, config } from './config.js';
import { seedIfEmpty } from './seed.js';
import { createStore } from './store/index.js';

if (config.isProd && !process.env.SESSION_SECRET) {
  console.warn('[trace] SESSION_SECRET is not set; sessions will reset when the server restarts.');
}

const store = createStore();
const { app: apiApp, service } = createApp(store);

let seedPromise: Promise<void> | null = null;
const ensureSeeded = () => {
  if (!seedPromise) {
    seedPromise = seedIfEmpty(store, service)
      .then((seeded) => {
        if (seeded) console.log('[trace] demo data seeded');
      })
      .catch((err) => {
        console.error('[trace] seeding failed', err instanceof Error ? err.message : err);
      });
  }
  return seedPromise;
};

const app = express();
app.set('trust proxy', 1);
app.use((_req, _res, next) => {
  void ensureSeeded().then(() => next(), next);
});
app.use(apiApp);

if (!process.env.VERCEL) {
  app.listen(config.port, () => {
    console.log(`[trace] API on :${config.port} · store=${store.kind} · ai=${aiEnabled() ? 'on' : 'off (rule fallback)'}`);
    void ensureSeeded();
  });
}

export default app;
