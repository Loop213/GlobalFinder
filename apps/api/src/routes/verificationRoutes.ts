import { Router } from 'express';
import { z } from 'zod';
import { decryptSecret } from '../config/crypto';
import { env } from '../config/env';
import { requireAuth, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { ApiProvider, Buyer, EmailValidation } from '../models';
import { validateEmailAddress } from '../services/emailValidationService';
import { normalizePhoneNumber } from '../services/phoneService';
import { enqueueJob } from '../services/queueService';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(requireAuth);

router.post(
  '/email',
  requirePermission('verification:run'),
  validateBody(
    z.object({
      email: z.string().min(3),
      buyerId: z.string().optional(),
      skipDnsLookup: z.boolean().optional().default(false),
    })
  ),
  async (req, res, next) => {
    try {
      const zbProvider = await ApiProvider.findOne({
        organizationId: req.auth!.organizationId,
        providerKey: 'zerobounce',
        isEnabled: true,
      }).select('+encryptedApiKey');

      const externalApiKey = zbProvider?.encryptedApiKey
        ? decryptSecret(zbProvider.encryptedApiKey)
        : env.ZEROBOUNCE_API_KEY || undefined;

      const result = await validateEmailAddress({
        organizationId: req.auth!.organizationId,
        email: req.body.email,
        buyerId: req.body.buyerId,
        externalApiKey,
        skipDnsLookup: req.body.skipDnsLookup,
      });

      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/bulk',
  requirePermission('verification:run'),
  validateBody(
    z.object({
      buyerIds: z.array(z.string()).optional(),
      skipDnsLookup: z.boolean().optional().default(false),
      async: z.boolean().optional().default(false),
    })
  ),
  async (req, res, next) => {
    try {
      let targetIds: string[] = req.body.buyerIds || [];
      if (!targetIds.length) {
        const unverified = await Buyer.find({
          organizationId: req.auth!.organizationId,
          isMerged: false,
          email: { $exists: true, $ne: '' },
          emailStatus: { $in: ['Not verified', 'Unknown'] },
        })
          .select('_id')
          .limit(200)
          .lean();
        targetIds = unverified.map((b) => b._id.toString());
      }

      if (req.body.async && targetIds.length > 10) {
        const jobId = `verify-${Date.now()}`;
        await enqueueJob('email-verification', jobId, {
          organizationId: req.auth!.organizationId,
          userId: req.auth!.userId,
          buyerIds: targetIds,
          skipDnsLookup: req.body.skipDnsLookup,
        });
        sendSuccess(res, { queued: true, jobId, totalCount: targetIds.length }, 202);
        return;
      }

      const buyers = await Buyer.find({
        _id: { $in: targetIds },
        organizationId: req.auth!.organizationId,
        isMerged: false,
        email: { $exists: true, $ne: '' },
      });

      const results = [];
      for (const buyer of buyers) {
        if (!buyer.email) continue;
        const r = await validateEmailAddress({
          organizationId: req.auth!.organizationId,
          email: buyer.email,
          buyerId: buyer._id.toString(),
          skipDnsLookup: req.body.skipDnsLookup,
        });
        results.push({ buyerId: buyer._id.toString(), ...r });
      }

      sendSuccess(res, {
        processed: results.length,
        summary: {
          validated: results.filter((r) => r.status === 'Validated').length,
          invalid: results.filter((r) => r.status === 'Invalid').length,
          risky: results.filter((r) => r.status === 'Risky').length,
          unknown: results.filter((r) => r.status === 'Unknown' || r.status === 'Not verified').length,
        },
        results,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/phone',
  requirePermission('verification:run'),
  validateBody(
    z.object({
      phone: z.string().min(3),
      country: z.string().optional(),
      buyerId: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const result = normalizePhoneNumber(req.body.phone, req.body.country);
      if (req.body.buyerId) {
        await Buyer.updateOne(
          { _id: req.body.buyerId, organizationId: req.auth!.organizationId },
          {
            $set: {
              normalizedPhone: result.normalizedPhone,
              phoneExtension: result.extension,
              phoneCountry: result.country,
              phoneValid: result.isValidFormat,
            },
          }
        );
      }
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/history', requirePermission('verification:run'), async (req, res, next) => {
  try {
    const history = await EmailValidation.find({
      organizationId: req.auth!.organizationId,
    })
      .sort({ verifiedAt: -1 })
      .limit(100)
      .lean();
    sendSuccess(res, history);
  } catch (err) {
    next(err);
  }
});

export default router;
