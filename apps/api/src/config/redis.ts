import IORedis from 'ioredis';
import { env } from './env';

let redisClient: IORedis | null = null;
let redisAvailable = false;

export async function initRedis(): Promise<{ available: boolean; client: IORedis | null }> {
  if (env.NODE_ENV === 'test') {
    redisAvailable = false;
    return { available: false, client: null };
  }

  try {
    const client = new IORedis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      connectTimeout: 2000,
      lazyConnect: true,
      retryStrategy: (times) => (times > 2 ? null : Math.min(times * 200, 1000)),
    });
    client.on('error', () => {
      redisAvailable = false;
    });
    await client.connect();
    await client.ping();
    redisClient = client;
    redisAvailable = true;
    return { available: true, client };
  } catch {
    redisAvailable = false;
    redisClient = null;
    return { available: false, client: null };
  }
}

export function getRedisClient(): IORedis | null {
  return redisClient;
}

export function isRedisAvailable(): boolean {
  return redisAvailable;
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
    redisAvailable = false;
  }
}
