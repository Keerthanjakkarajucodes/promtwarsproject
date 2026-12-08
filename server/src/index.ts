import { createApp } from './app.js';
import { aiEnabled, config } from './config.js';
import { seedIfEmpty } from './seed.js';
import { createStore } from './store/index.js';

if (config.isProd && !process.env.SESSION_SECRET) {
  console.warn('[trace] SESSION_SECRET is not set; sessions will reset when the server restarts.');
}

const store = createStore();
const { app, service } = createApp(store);

app.listen(config.port, () => {
  console.log(`[trace] API on :${config.port} · store=${store.kind} · ai=${aiEnabled() ? 'on' : 'off (rule fallback)'}`);
  seedIfEmpty(store, service)
    .then((seeded) => seeded && console.log('[trace] demo data seeded'))
    .catch((err) => console.error('[trace] seeding failed', err instanceof Error ? err.message : err));
});
