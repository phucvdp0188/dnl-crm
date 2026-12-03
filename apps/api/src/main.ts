import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { initSentry } from './observability/sentry.js';

const env = loadEnv();
initSentry(env);
const app = await createApp({ env });
await app.listen(env.PORT, env.HOST);
