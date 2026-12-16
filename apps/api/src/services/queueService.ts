import { Queue, Worker, Job } from 'bullmq';
import { isRedisAvailable, getRedisClient } from '../config/redis';
import { env } from '../config/env';

export type QueueName = 'search-jobs' | 'email-verification' | 'campaign-outreach';

type JobHandler<T = unknown> = (payload: T, jobId: string) => Promise<void>;

const handlers = new Map<QueueName, JobHandler>();
const queues = new Map<QueueName, Queue>();
const workers = new Map<QueueName, Worker>();

interface FailedJobEntry {
  id: string;
  queue: QueueName;
  payload: unknown;
  error: string;
  failedAt: Date;
}

const recentFailedJobs: FailedJobEntry[] = [];

export function getFailedJobsSnapshot(): FailedJobEntry[] {
  return [...recentFailedJobs].slice(-100);
}

export function registerQueueHandler<T>(queueName: QueueName, handler: JobHandler<T>): void {
  handlers.set(queueName, handler as JobHandler);
}

export function startBullWorkers(): void {
  const redis = getRedisClient();
  if (!redis || !isRedisAvailable()) {
    return;
  }

  const queueNames: QueueName[] = ['search-jobs', 'email-verification', 'campaign-outreach'];
  for (const name of queueNames) {
    if (workers.has(name)) continue;
    const worker = new Worker(
      name,
      async (job: Job) => {
        const handler = handlers.get(name);
        if (!handler) throw new Error(`No handler registered for ${name}`);
        await handler(job.data, job.id || '');
      },
      { connection: redis, concurrency: 3 }
    );

    worker.on('failed', (job, err) => {
      recentFailedJobs.push({
        id: job?.id || 'unknown',
        queue: name,
        payload: job?.data,
        error: err.message,
        failedAt: new Date(),
      });
    });

    workers.set(name, worker);
  }
}

export async function enqueueJob<T>(
  queueName: QueueName,
  jobId: string,
  payload: T,
  options?: { delayMs?: number }
): Promise<{ mode: 'bullmq' | 'in_memory'; jobId: string }> {
  const redis = getRedisClient();

  if (redis && isRedisAvailable()) {
    let queue = queues.get(queueName);
    if (!queue) {
      queue = new Queue(queueName, { connection: redis });
      queues.set(queueName, queue);
    }
    await queue.add(queueName, payload, {
      jobId,
      delay: options?.delayMs,
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 200,
      removeOnFail: 200,
    });
    return { mode: 'bullmq', jobId };
  }

  if (!env.ALLOW_IN_MEMORY_QUEUE && env.NODE_ENV === 'production') {
    throw new Error('Redis is required in production when ALLOW_IN_MEMORY_QUEUE=false');
  }

  const handler = handlers.get(queueName);
  if (handler) {
    const run = async () => {
      try {
        await handler(payload, jobId);
      } catch (err) {
        recentFailedJobs.push({
          id: jobId,
          queue: queueName,
          payload,
          error: err instanceof Error ? err.message : 'In-memory job failed',
          failedAt: new Date(),
        });
      }
    };
    if (options?.delayMs && options.delayMs > 0) {
      setTimeout(() => void run(), Math.min(options.delayMs, 5000));
    } else {
      setImmediate(() => void run());
    }
  }

  return { mode: 'in_memory', jobId };
}

export async function closeQueues(): Promise<void> {
  for (const w of workers.values()) {
    await w.close().catch(() => {});
  }
  for (const q of queues.values()) {
    await q.close().catch(() => {});
  }
  workers.clear();
  queues.clear();
}
