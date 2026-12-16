import { createApp } from './app';
import { connectDatabase } from './config/db';
import { env } from './config/env';
import { initRedis } from './config/redis';
import { ensureSystemRoles } from './services/authService';
import { startBullWorkers } from './services/queueService';
import { registerAllQueueHandlers } from './workers/jobHandlers';

async function bootstrap() {
  await connectDatabase(env.MONGODB_URI);
  await ensureSystemRoles();

  const redisStatus = await initRedis();
  registerAllQueueHandlers();
  if (redisStatus.available) {
    startBullWorkers();
    console.log('[API] Redis connected — BullMQ workers active');
  } else {
    console.log('[API] Redis not detected — using in-memory background queue fallback for dev');
  }

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[API] Global Buyer Finder AI listening on http://localhost:${env.PORT}`);
    console.log(`[API] OpenAPI docs at http://localhost:${env.PORT}/api-docs`);
  });
}

bootstrap().catch((err) => {
  console.error('[API] Failed to start server:', err);
  process.exit(1);
});
