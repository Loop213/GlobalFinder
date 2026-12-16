import crypto from 'crypto';
import { decryptSecret } from '../config/crypto';
import { env } from '../config/env';
import { getRedisClient, isRedisAvailable } from '../config/redis';
import { ApiProvider, ApiUsageLog } from '../models';
import {
  BuyerDiscoveryProvider,
  DiscoverySearchQuery,
  ProviderExecutionResult,
} from './types';

const memoryCache = new Map<string, { expiresAt: number; value: unknown }>();
const minuteWindowCounters = new Map<string, { windowStart: number; count: number }>();

function makeCacheKey(providerKey: string, query: DiscoverySearchQuery): string {
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ providerKey, query }))
    .digest('hex');
  return `gbf:provider_cache:${providerKey}:${hash}`;
}

async function getCachedResult<T>(key: string): Promise<T | null> {
  const redis = getRedisClient();
  if (redis && isRedisAvailable()) {
    try {
      const raw = await redis.get(key);
      if (raw) return JSON.parse(raw) as T;
    } catch {
      // Fall back to memory cache
    }
  }
  const entry = memoryCache.get(key);
  if (entry && entry.expiresAt > Date.now()) {
    return entry.value as T;
  }
  if (entry) memoryCache.delete(key);
  return null;
}

async function setCachedResult(key: string, value: unknown, ttlSeconds = 1800): Promise<void> {
  const redis = getRedisClient();
  if (redis && isRedisAvailable()) {
    try {
      await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      // Ignore redis cache error
    }
  }
  memoryCache.set(key, { expiresAt: Date.now() + ttlSeconds * 1000, value });
}

function cleanEnv(val?: string): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed.startsWith('your-')) return undefined;
  return trimmed;
}

function getEnvFallbackCredentials(providerKey: BuyerDiscoveryProvider['key']): {
  apiKey?: string;
  secondarySecret?: string;
} {
  switch (providerKey) {
    case 'google_places':
      return { apiKey: cleanEnv(env.GOOGLE_PLACES_API_KEY) };
    case 'google_cse':
      return {
        apiKey: cleanEnv(env.GOOGLE_CSE_API_KEY),
        secondarySecret: cleanEnv(env.GOOGLE_CSE_CX),
      };
    case 'apollo':
      return { apiKey: cleanEnv(env.APOLLO_API_KEY) };
    case 'hunter':
      return { apiKey: cleanEnv(env.HUNTER_API_KEY) };
    case 'gemini_search':
      return { apiKey: cleanEnv(env.GEMINI_API_KEY) };
    default:
      return {};
  }
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  retries = 2
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const resp = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(12000),
      });
      if (resp.status === 429 || resp.status >= 500) {
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
          continue;
        }
      }
      return resp;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Provider network request failed');
}

export async function executeProviderSearch(params: {
  provider: BuyerDiscoveryProvider;
  organizationId: string;
  userId?: string;
  query: DiscoverySearchQuery;
}): Promise<ProviderExecutionResult> {
  const { provider, organizationId, userId, query } = params;
  const startedAt = Date.now();

  const lookupKey = provider.key === 'gemini_search' ? 'gemini' : provider.key;
  const providerDoc = await ApiProvider.findOne({
    organizationId,
    providerKey: lookupKey,
  }).select('+encryptedApiKey +encryptedSecondarySecret');

  const envFallback = getEnvFallbackCredentials(provider.key);
  let apiKey = envFallback.apiKey;
  let secondarySecret = envFallback.secondarySecret;

  if (providerDoc) {
    if (providerDoc.encryptedApiKey) {
      apiKey = decryptSecret(providerDoc.encryptedApiKey);
    }
    if (providerDoc.encryptedSecondarySecret) {
      secondarySecret = decryptSecret(providerDoc.encryptedSecondarySecret);
    }
    if (!providerDoc.isEnabled && !apiKey) {
      return {
        provider: provider.key,
        status: 'not_configured',
        message: `${provider.displayName} is disabled or missing credentials. Configure it in Integrations or use Manual Research.`,
        candidates: [],
        creditsUsed: 0,
        estimatedCostUsd: 0,
        cached: false,
      };
    }
    if (
      providerDoc.monthlyCreditLimit > 0 &&
      providerDoc.monthlyCreditsUsed >= providerDoc.monthlyCreditLimit
    ) {
      return {
        provider: provider.key,
        status: 'quota_exceeded',
        message: `Monthly credit limit reached for ${provider.displayName}.`,
        candidates: [],
        creditsUsed: 0,
        estimatedCostUsd: 0,
        cached: false,
      };
    }
  }

  if (!apiKey) {
    return {
      provider: provider.key,
      status: 'not_configured',
      message: `${provider.displayName} API key is not configured. Add credentials in Settings / Integrations or use Manual Research.`,
      candidates: [],
      creditsUsed: 0,
      estimatedCostUsd: 0,
      cached: false,
    };
  }

  // Per-minute org rate-limit guard
  const rateLimit = providerDoc?.rateLimitPerMinute || 30;
  const rateKey = `${organizationId}:${provider.key}`;
  const now = Date.now();
  const bucket = minuteWindowCounters.get(rateKey);
  if (!bucket || now - bucket.windowStart > 60_000) {
    minuteWindowCounters.set(rateKey, { windowStart: now, count: 1 });
  } else {
    if (bucket.count >= rateLimit) {
      await ApiUsageLog.create({
        organizationId,
        userId,
        providerKey: provider.key,
        operation: 'buyer_discovery',
        creditsUsed: 0,
        estimatedCostUsd: 0,
        latencyMs: Date.now() - startedAt,
        status: 'rate_limited',
      });
      return {
        provider: provider.key,
        status: 'rate_limited',
        message: `Rate limit reached for ${provider.displayName} (${rateLimit}/min).`,
        candidates: [],
        creditsUsed: 0,
        estimatedCostUsd: 0,
        cached: false,
      };
    }
    bucket.count++;
  }

  // Check cache
  const cacheKey = makeCacheKey(provider.key, query);
  const cached = await getCachedResult<{
    candidates: ProviderExecutionResult['candidates'];
  }>(cacheKey);
  if (cached) {
    await ApiUsageLog.create({
      organizationId,
      userId,
      providerKey: provider.key,
      operation: 'buyer_discovery',
      creditsUsed: 0,
      estimatedCostUsd: 0,
      latencyMs: Date.now() - startedAt,
      status: 'cached',
    });
    return {
      provider: provider.key,
      status: 'ok',
      candidates: cached.candidates,
      creditsUsed: 0,
      estimatedCostUsd: 0,
      cached: true,
    };
  }

  try {
    const result = await provider.search(query, { apiKey, secondarySecret });
    const costPerCredit = providerDoc?.costPerCreditUsd ?? provider.defaultCostPerCreditUsd;
    const estimatedCostUsd = Number((result.creditsUsed * costPerCredit).toFixed(4));

    await setCachedResult(cacheKey, { candidates: result.candidates }, 1800);

    if (providerDoc) {
      await ApiProvider.updateOne(
        { _id: providerDoc._id },
        {
          $inc: { monthlyCreditsUsed: result.creditsUsed },
          $set: { lastUsedAt: new Date(), lastError: undefined },
        }
      );
    }

    await ApiUsageLog.create({
      organizationId,
      userId,
      providerKey: provider.key,
      operation: 'buyer_discovery',
      creditsUsed: result.creditsUsed,
      estimatedCostUsd,
      latencyMs: Date.now() - startedAt,
      status: 'success',
      metadata: { resultsFound: result.candidates.length },
    });

    return {
      provider: provider.key,
      status: 'ok',
      candidates: result.candidates,
      creditsUsed: result.creditsUsed,
      estimatedCostUsd,
      cached: false,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Provider request failed';
    if (providerDoc) {
      await ApiProvider.updateOne({ _id: providerDoc._id }, { $set: { lastError: msg } });
    }
    await ApiUsageLog.create({
      organizationId,
      userId,
      providerKey: provider.key,
      operation: 'buyer_discovery',
      creditsUsed: 0,
      estimatedCostUsd: 0,
      latencyMs: Date.now() - startedAt,
      status: 'error',
      errorMessage: msg,
    });
    return {
      provider: provider.key,
      status: 'error',
      message: `${provider.displayName} failed: ${msg}. Try Manual Research or verify provider credentials.`,
      candidates: [],
      creditsUsed: 0,
      estimatedCostUsd: 0,
      cached: false,
    };
  }
}
