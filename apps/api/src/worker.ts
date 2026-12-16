import { connectDatabase } from './config/db';
import { env } from './config/env';
import { initRedis } from './config/redis';
import { startBullWorkers } from './services/queueService';
import { registerAllQueueHandlers } from './workers/jobHandlers';

async function main() {
  await connectDatabase(env.MONGODB_URI);
  const { available } = await initRedis();
  registerAllQueueHandlers();

  if (!available) {
    console.warn('[Worker] Redis not available; BullMQ worker waiting for Redis.');
    return;
  }

  startBullWorkers();
  console.log('[Worker] BullMQ workers listening on search-jobs, email-verification, campaign-outreach');
}

main().catch((err) => {
  console.error('[Worker] Fatal error:', err);
  process.exit(1);
});
