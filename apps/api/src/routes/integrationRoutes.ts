import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { encryptSecret, maskSecret } from '../config/crypto';
import { env } from '../config/env';
import { requireAuth, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { ApiProvider, Organization } from '../models';
import {
  disconnectGmail,
  getGmailAuthUrl,
  GMAIL_MINIMUM_SCOPES,
  handleGmailOAuthCallback,
  syncGmailRepliesAndBounces,
} from '../services/gmailService';
import { logAudit } from '../services/auditService';
import { Errors } from '../utils/errors';
import { sendSuccess } from '../utils/response';

const router = Router();

const DEFAULT_PROVIDERS = [
  { providerKey: 'google_places', displayName: 'Google Places API', costPerCreditUsd: 0.032 },
  { providerKey: 'google_cse', displayName: 'Google Programmable Search API', costPerCreditUsd: 0.005 },
  { providerKey: 'apollo', displayName: 'Apollo.io API', costPerCreditUsd: 0.05 },
  { providerKey: 'hunter', displayName: 'Hunter.io Domain Search API', costPerCreditUsd: 0.04 },
  { providerKey: 'zerobounce', displayName: 'ZeroBounce Email Verification', costPerCreditUsd: 0.008 },
  { providerKey: 'gemini', displayName: 'Google Gemini AI', costPerCreditUsd: 0.002 },
] as const;

// OAuth callback cannot rely on Authorization header; verifies signed state JWT
router.get('/gmail/callback', async (req, res, next) => {
  try {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    if (!code || !state) {
      throw Errors.badRequest('Missing OAuth code or state');
    }

    const decoded = jwt.verify(state, env.JWT_ACCESS_SECRET) as {
      org: string;
      sub: string;
      purpose: string;
    };
    if (decoded.purpose !== 'gmail_oauth') {
      throw Errors.unauthorized('Invalid OAuth state');
    }

    const result = await handleGmailOAuthCallback({
      organizationId: decoded.org,
      userId: decoded.sub,
      code,
    });

    await logAudit({
      organizationId: decoded.org,
      actorUserId: decoded.sub,
      action: 'gmail_connected',
      resourceType: 'integration',
      details: { email: result.email },
    });

    res.redirect(`${env.FRONTEND_URL}/integrations?gmail=connected&email=${encodeURIComponent(result.email)}`);
  } catch (err) {
    next(err);
  }
});

router.use(requireAuth);

router.get('/gmail/status', async (req, res, next) => {
  try {
    const org = await Organization.findById(req.auth!.organizationId).lean();
    sendSuccess(res, {
      connected: Boolean(org?.gmailIntegration?.connected),
      email: org?.gmailIntegration?.email || null,
      connectedAt: org?.gmailIntegration?.connectedAt || null,
      scopes: org?.gmailIntegration?.scopes || GMAIL_MINIMUM_SCOPES,
      oauthConfigured: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/gmail/auth-url', requirePermission('integrations:manage'), async (req, res, next) => {
  try {
    const stateToken = jwt.sign(
      {
        org: req.auth!.organizationId,
        sub: req.auth!.userId,
        purpose: 'gmail_oauth',
      },
      env.JWT_ACCESS_SECRET,
      { expiresIn: '10m' }
    );
    const url = getGmailAuthUrl(stateToken);
    sendSuccess(res, { url });
  } catch (err) {
    next(err);
  }
});

router.post('/gmail/disconnect', requirePermission('integrations:manage'), async (req, res, next) => {
  try {
    await disconnectGmail(req.auth!.organizationId);
    await logAudit({
      organizationId: req.auth!.organizationId,
      actorUserId: req.auth!.userId,
      action: 'gmail_disconnected',
      resourceType: 'integration',
    });
    sendSuccess(res, { connected: false });
  } catch (err) {
    next(err);
  }
});

router.post('/gmail/sync', requirePermission('campaigns:read'), async (req, res, next) => {
  try {
    const result = await syncGmailRepliesAndBounces(req.auth!.organizationId);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

router.get('/providers', requirePermission('integrations:manage'), async (req, res, next) => {
  try {
    const existing = await ApiProvider.find({
      organizationId: req.auth!.organizationId,
    }).lean();

    const byKey = new Map(existing.map((p) => [p.providerKey, p]));
    const result = DEFAULT_PROVIDERS.map((def) => {
      const doc = byKey.get(def.providerKey);
      return {
        providerKey: def.providerKey,
        displayName: def.displayName,
        isEnabled: doc?.isEnabled || false,
        hasKey: Boolean(doc?.keyPreview),
        keyPreview: doc?.keyPreview || '',
        rateLimitPerMinute: doc?.rateLimitPerMinute || 30,
        monthlyCreditLimit: doc?.monthlyCreditLimit ?? 1000,
        monthlyCreditsUsed: doc?.monthlyCreditsUsed ?? 0,
        costPerCreditUsd: doc?.costPerCreditUsd ?? def.costPerCreditUsd,
        lastUsedAt: doc?.lastUsedAt || null,
        lastError: doc?.lastError || null,
      };
    });

    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

router.put(
  '/providers/:key',
  requirePermission('integrations:manage'),
  validateBody(
    z.object({
      isEnabled: z.boolean().optional(),
      apiKey: z.string().optional(),
      secondarySecret: z.string().optional(),
      rateLimitPerMinute: z.coerce.number().min(1).max(1000).optional(),
      monthlyCreditLimit: z.coerce.number().min(0).optional(),
      costPerCreditUsd: z.coerce.number().min(0).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const def = DEFAULT_PROVIDERS.find((p) => p.providerKey === req.params.key);
      if (!def) throw Errors.badRequest('Unknown API provider key');

      const update: Record<string, unknown> = {
        displayName: def.displayName,
        updatedBy: req.auth!.userId,
      };
      if (req.body.isEnabled !== undefined) update.isEnabled = req.body.isEnabled;
      if (req.body.rateLimitPerMinute !== undefined)
        update.rateLimitPerMinute = req.body.rateLimitPerMinute;
      if (req.body.monthlyCreditLimit !== undefined)
        update.monthlyCreditLimit = req.body.monthlyCreditLimit;
      if (req.body.costPerCreditUsd !== undefined)
        update.costPerCreditUsd = req.body.costPerCreditUsd;

      if (req.body.apiKey && req.body.apiKey.trim()) {
        update.encryptedApiKey = encryptSecret(req.body.apiKey.trim());
        update.keyPreview = maskSecret(req.body.apiKey.trim());
      }
      if (req.body.secondarySecret && req.body.secondarySecret.trim()) {
        update.encryptedSecondarySecret = encryptSecret(req.body.secondarySecret.trim());
      }

      const saved = await ApiProvider.findOneAndUpdate(
        { organizationId: req.auth!.organizationId, providerKey: def.providerKey },
        { $set: update },
        { upsert: true, new: true }
      ).lean();

      await logAudit({
        organizationId: req.auth!.organizationId,
        actorUserId: req.auth!.userId,
        actorEmail: req.auth!.email,
        action: 'api_provider_updated',
        resourceType: 'api_provider',
        resourceId: def.providerKey,
      });

      sendSuccess(res, {
        providerKey: saved.providerKey,
        displayName: saved.displayName,
        isEnabled: saved.isEnabled,
        hasKey: Boolean(saved.keyPreview),
        keyPreview: saved.keyPreview || '',
        rateLimitPerMinute: saved.rateLimitPerMinute,
        monthlyCreditLimit: saved.monthlyCreditLimit,
        monthlyCreditsUsed: saved.monthlyCreditsUsed,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
