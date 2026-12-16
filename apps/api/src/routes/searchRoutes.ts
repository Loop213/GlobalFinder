import { Router } from 'express';
import { z } from 'zod';
import { BUYER_CATEGORIES, BuyerCategory } from '@gbf/shared';
import { requireAuth, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  Buyer,
  BuyerSource,
  Organization,
  Product,
  SearchJob,
  SearchResult,
} from '../models';
import { generateRandomToken } from '../config/crypto';
import { upsertCompanyForBuyer } from '../services/dedupService';
import { calculateLeadScore } from '../services/leadScoringService';
import { normalizePhoneNumber } from '../services/phoneService';
import { enqueueJob } from '../services/queueService';
import { Errors } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import {
  normalizeCompanyName,
  normalizeDomain,
  normalizeEmail,
} from '../utils/sanitize';

const router = Router();
router.use(requireAuth);

const createSearchSchema = z.object({
  productId: z.string().optional(),
  productName: z.string().optional(),
  country: z.string().optional(),
  state: z.string().optional(),
  city: z.string().optional(),
  postalCode: z.string().optional(),
  industry: z.string().optional(),
  companySize: z.string().optional(),
  buyerCategory: z.string().optional(),
  keywords: z.array(z.string()).optional().default([]),
  generatedKeywords: z.array(z.string()).optional().default([]),
  contactDesignation: z.string().optional(),
  requireWebsite: z.boolean().optional().default(false),
  requireEmail: z.boolean().optional().default(false),
  requirePhone: z.boolean().optional().default(false),
  dataSources: z.array(z.string()).min(1).default(['google_places']),
  maxResults: z.coerce.number().min(1).max(200).default(25),
});

router.post(
  '/',
  requirePermission('search:run'),
  validateBody(createSearchSchema),
  async (req, res, next) => {
    try {
      let productName = req.body.productName;
      if (req.body.productId && !productName) {
        const prod = await Product.findOne({
          _id: req.body.productId,
          organizationId: req.auth!.organizationId,
        }).lean();
        if (prod) productName = prod.name;
      }

      const job = await SearchJob.create({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        productId: req.body.productId || undefined,
        filters: {
          ...req.body,
          productName,
        },
        generatedKeywords: req.body.generatedKeywords || req.body.keywords || [],
        status: 'queued',
        progress: 0,
      });

      await enqueueJob('search-jobs', job._id.toString(), {
        searchJobId: job._id.toString(),
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
      });

      sendSuccess(res, job, 202);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/history', requirePermission('search:run'), async (req, res, next) => {
  try {
    const jobs = await SearchJob.find({
      organizationId: req.auth!.organizationId,
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    sendSuccess(res, jobs);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requirePermission('search:run'), async (req, res, next) => {
  try {
    const job = await SearchJob.findOne({
      _id: req.params.id,
      organizationId: req.auth!.organizationId,
    }).lean();
    if (!job) throw Errors.notFound('Search job not found');

    const results = await SearchResult.find({
      searchJobId: job._id,
      organizationId: req.auth!.organizationId,
    })
      .sort({ createdAt: 1 })
      .lean();

    sendSuccess(res, { job, results });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', requirePermission('search:run'), async (req, res, next) => {
  try {
    const job = await SearchJob.findOneAndUpdate(
      {
        _id: req.params.id,
        organizationId: req.auth!.organizationId,
        status: { $in: ['queued', 'running'] },
      },
      { $set: { status: 'cancelled', cancelledAt: new Date() } },
      { new: true }
    );
    if (!job) throw Errors.notFound('Active search job not found');
    sendSuccess(res, job);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/import-results',
  requirePermission('buyers:write'),
  validateBody(
    z.object({
      resultIds: z.array(z.string()).min(1),
      productId: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const job = await SearchJob.findOne({
        _id: req.params.id,
        organizationId: req.auth!.organizationId,
      });
      if (!job) throw Errors.notFound('Search job not found');

      const results = await SearchResult.find({
        _id: { $in: req.body.resultIds },
        searchJobId: job._id,
        organizationId: req.auth!.organizationId,
        importedBuyerId: { $exists: false },
      });

      const [org, product] = await Promise.all([
        Organization.findById(req.auth!.organizationId).lean(),
        req.body.productId || job.productId
          ? Product.findById(req.body.productId || job.productId).lean()
          : null,
      ]);

      const importedIds: string[] = [];
      for (const r of results) {
        if (r.isDuplicate) continue;
        const email = normalizeEmail(r.email);
        const phoneNorm = normalizePhoneNumber(r.phone, r.country);
        const buyerType = BUYER_CATEGORIES.includes(r.buyerCategory as BuyerCategory)
          ? (r.buyerCategory as BuyerCategory)
          : 'Unknown';

        const company = await upsertCompanyForBuyer(req.auth!.organizationId, {
          companyName: r.companyName,
          website: r.website,
          industry: r.industry,
          country: r.country,
          state: r.state,
          city: r.city,
          address: r.address,
          postalCode: r.postalCode,
          description: r.description,
          linkedinUrl: r.linkedinUrl,
        });

        const scoreRes = calculateLeadScore(
          {
            companyName: r.companyName,
            buyerType,
            website: r.website,
            email,
            emailStatus: 'Not verified',
            phone: phoneNorm.normalizedPhone || r.phone,
            phoneValid: phoneNorm.isValidFormat,
            country: r.country,
            city: r.city,
            address: r.address,
            linkedinUrl: r.linkedinUrl,
            relevanceEvidence: r.relevanceEvidence,
          },
          product,
          org?.scoringWeights
        );

        const buyerCode = `BUY-${Date.now().toString(36).toUpperCase()}-${generateRandomToken(2).toUpperCase()}`;
        const buyer = await Buyer.create({
          organizationId: req.auth!.organizationId,
          companyId: company._id,
          productId: product?._id,
          createdBy: req.auth!.userId,
          buyerCode,
          companyName: r.companyName,
          normalizedCompanyName:
            normalizeCompanyName(r.companyName) || r.companyName.toLowerCase(),
          contactName: r.contactName,
          designation: r.designation,
          industry: r.industry,
          buyerType,
          website: r.website,
          normalizedDomain: normalizeDomain(r.website),
          email,
          normalizedEmail: email,
          emailStatus: 'Not verified',
          phone: r.phone,
          normalizedPhone: phoneNorm.normalizedPhone,
          phoneCountry: phoneNorm.country,
          phoneValid: r.phone ? phoneNorm.isValidFormat : undefined,
          country: r.country,
          state: r.state,
          city: r.city,
          address: r.address,
          postalCode: r.postalCode,
          description: r.description,
          relevantProducts: product ? [product.name] : [],
          linkedinUrl: r.linkedinUrl,
          sourceUrl: r.sourceUrl,
          dataProvider: r.provider,
          researchSource: 'Authorized API Provider',
          providerExternalId: r.providerExternalId,
          relevanceEvidence: r.relevanceEvidence,
          leadScore: scoreRes.leadScore,
          priority: scoreRes.priority,
          scoreBreakdown: scoreRes.breakdown,
        });

        await BuyerSource.create({
          organizationId: req.auth!.organizationId,
          buyerId: buyer._id,
          dataProvider: r.provider,
          researchSource: 'Authorized API Provider',
          sourceUrl: r.sourceUrl,
          providerExternalId: r.providerExternalId,
          collectedBy: req.auth!.userId,
        });

        r.importedBuyerId = buyer._id;
        r.importedAt = new Date();
        await r.save();
        importedIds.push(buyer._id.toString());
      }

      await SearchJob.updateOne(
        { _id: job._id },
        { $inc: { importedCount: importedIds.length } }
      );

      sendSuccess(res, { importedCount: importedIds.length, buyerIds: importedIds }, 201);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
