import { Router } from 'express';
import { z } from 'zod';
import { BUYER_CATEGORIES, EMAIL_TEMPLATE_TYPES } from '@gbf/shared';
import { decryptSecret } from '../config/crypto';
import { requireAuth, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { ApiProvider, Buyer, Organization, Product } from '../models';
import { logActivity } from '../services/auditService';
import {
  classifyBuyerWithAI,
  generateOutreachEmailWithAI,
  generateSearchKeywordsWithAI,
} from '../services/geminiService';
import { calculateLeadScore } from '../services/leadScoringService';
import { Errors } from '../utils/errors';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(requireAuth);

async function getOrgGeminiKey(organizationId: string): Promise<string | undefined> {
  const provider = await ApiProvider.findOne({
    organizationId,
    providerKey: 'gemini',
    isEnabled: true,
  }).select('+encryptedApiKey');
  if (provider?.encryptedApiKey) {
    return decryptSecret(provider.encryptedApiKey);
  }
  return undefined;
}

router.post(
  '/classify',
  requirePermission('ai:run'),
  validateBody(
    z.object({
      buyerId: z.string().min(1),
      productId: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const buyer = await Buyer.findOne({
        _id: req.body.buyerId,
        organizationId: req.auth!.organizationId,
        isMerged: false,
      });
      if (!buyer) throw Errors.notFound('Buyer not found');

      const productId = req.body.productId || buyer.productId?.toString();
      const product = productId
        ? await Product.findOne({
            _id: productId,
            organizationId: req.auth!.organizationId,
          }).lean()
        : await Product.findOne({ organizationId: req.auth!.organizationId }).lean();

      const org = await Organization.findById(req.auth!.organizationId).lean();
      const geminiApiKey = await getOrgGeminiKey(req.auth!.organizationId);

      const classification = await classifyBuyerWithAI({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        geminiApiKey,
        buyer: {
          companyName: buyer.companyName,
          website: buyer.website,
          industry: buyer.industry,
          country: buyer.country,
          description: buyer.description,
          designation: buyer.designation,
          relevantProducts: buyer.relevantProducts,
          relevanceEvidence: buyer.relevanceEvidence,
          sourceUrl: buyer.sourceUrl,
        },
        product: product
          ? {
              name: product.name,
              offeringType: product.offeringType,
              category: product.category,
              description: product.description,
              targetBuyerCategories: product.targetBuyerCategories,
              keywords: product.keywords,
            }
          : {
              name: buyer.relevantProducts?.[0] || 'B2B Export Offering',
              offeringType: 'product',
              category: buyer.industry || 'General Trade',
              description: 'General B2B supply & procurement',
            },
      });

      buyer.aiClassification = {
        ...classification,
        classifiedAt: new Date(),
      };
      if (classification.buyerType !== 'Unknown') {
        buyer.buyerType = classification.buyerType;
      }

      const scoreRes = calculateLeadScore(buyer, product, org?.scoringWeights);
      buyer.leadScore = scoreRes.leadScore;
      buyer.priority = scoreRes.priority;
      buyer.scoreBreakdown = scoreRes.breakdown;
      await buyer.save();

      await logActivity({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        userName: req.auth!.name,
        buyerId: buyer._id.toString(),
        type: 'ai_classified',
        title: `AI classified ${buyer.companyName} as ${classification.buyerType}`,
        description: `Score: ${buyer.leadScore}/100 (${buyer.priority})`,
      });

      sendSuccess(res, {
        classification: buyer.aiClassification,
        leadScore: buyer.leadScore,
        priority: buyer.priority,
        scoreBreakdown: buyer.scoreBreakdown,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/classify/:id/review',
  requirePermission('buyers:write'),
  validateBody(
    z.object({
      buyerType: z.enum(BUYER_CATEGORIES),
      needsReview: z.boolean().default(false),
      classificationReason: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const buyer = await Buyer.findOne({
        _id: req.params.id,
        organizationId: req.auth!.organizationId,
      });
      if (!buyer) throw Errors.notFound('Buyer not found');

      buyer.buyerType = req.body.buyerType;
      if (!buyer.aiClassification) {
        buyer.aiClassification = {
          buyerType: req.body.buyerType,
          relevanceScore: 60,
          productMatch: true,
          businessType: buyer.industry || 'Manually reviewed',
          evidence: buyer.relevanceEvidence || [],
          confidenceScore: 100,
          priority: buyer.priority,
          recommendedAction: 'Manually reviewed',
          classificationReason: req.body.classificationReason || 'Reviewed by analyst',
          needsReview: req.body.needsReview,
          reviewedBy: req.auth!.userId as never,
          reviewedAt: new Date(),
        };
      } else {
        buyer.aiClassification.buyerType = req.body.buyerType;
        buyer.aiClassification.needsReview = req.body.needsReview;
        if (req.body.classificationReason) {
          buyer.aiClassification.classificationReason = req.body.classificationReason;
        }
        buyer.aiClassification.reviewedBy = req.auth!.userId as never;
        buyer.aiClassification.reviewedAt = new Date();
      }

      const [org, product] = await Promise.all([
        Organization.findById(req.auth!.organizationId).lean(),
        buyer.productId ? Product.findById(buyer.productId).lean() : null,
      ]);
      const scoreRes = calculateLeadScore(buyer, product, org?.scoringWeights);
      buyer.leadScore = scoreRes.leadScore;
      buyer.priority = scoreRes.priority;
      buyer.scoreBreakdown = scoreRes.breakdown;
      await buyer.save();

      sendSuccess(res, buyer);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/score',
  requirePermission('ai:run'),
  validateBody(
    z.object({
      buyerId: z.string().min(1),
      productId: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const buyer = await Buyer.findOne({
        _id: req.body.buyerId,
        organizationId: req.auth!.organizationId,
      });
      if (!buyer) throw Errors.notFound('Buyer not found');

      const [org, product] = await Promise.all([
        Organization.findById(req.auth!.organizationId).lean(),
        req.body.productId || buyer.productId
          ? Product.findOne({
              _id: req.body.productId || buyer.productId,
              organizationId: req.auth!.organizationId,
            }).lean()
          : null,
      ]);

      const scoreRes = calculateLeadScore(buyer, product, org?.scoringWeights);
      buyer.leadScore = scoreRes.leadScore;
      buyer.priority = scoreRes.priority;
      buyer.scoreBreakdown = scoreRes.breakdown;
      await buyer.save();

      sendSuccess(res, scoreRes);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/generate-email',
  requirePermission('ai:run'),
  validateBody(
    z.object({
      buyerId: z.string().min(1),
      productId: z.string().optional(),
      templateType: z.enum(EMAIL_TEMPLATE_TYPES).default('First introduction email'),
      language: z.string().default('English'),
      tone: z.enum(['professional', 'consultative', 'concise', 'warm']).default('professional'),
      length: z.enum(['short', 'medium', 'detailed']).default('medium'),
    })
  ),
  async (req, res, next) => {
    try {
      const [buyer, org, geminiApiKey] = await Promise.all([
        Buyer.findOne({ _id: req.body.buyerId, organizationId: req.auth!.organizationId }).lean(),
        Organization.findById(req.auth!.organizationId).lean(),
        getOrgGeminiKey(req.auth!.organizationId),
      ]);
      if (!buyer) throw Errors.notFound('Buyer not found');

      const product =
        req.body.productId || buyer.productId
          ? await Product.findOne({
              _id: req.body.productId || buyer.productId,
              organizationId: req.auth!.organizationId,
            }).lean()
          : await Product.findOne({ organizationId: req.auth!.organizationId }).lean();

      const generated = await generateOutreachEmailWithAI({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        geminiApiKey,
        templateType: req.body.templateType,
        language: req.body.language,
        tone: req.body.tone,
        length: req.body.length,
        buyer: {
          companyName: buyer.companyName,
          contactName: buyer.contactName,
          designation: buyer.designation,
          buyerType: buyer.buyerType,
          country: buyer.country,
          relevanceEvidence: buyer.relevanceEvidence,
        },
        product: product
          ? {
              name: product.name,
              offeringType: product.offeringType,
              description: product.description,
              uniqueSellingPoints: product.uniqueSellingPoints,
              priceRange: product.priceRange,
              minimumOrderQuantity: product.minimumOrderQuantity,
            }
          : {
              name: 'International Supply Partnership',
              offeringType: 'product',
              description: 'Quality export and wholesale supply solutions',
              uniqueSellingPoints: ['Reliable fulfillment', 'Competitive B2B terms'],
            },
        sender: {
          companyName: org?.senderCompanyDetails?.legalName || org?.name || 'Our Company',
          senderName: org?.senderCompanyDetails?.senderName || req.auth!.name,
          senderTitle: org?.senderCompanyDetails?.senderTitle || 'Business Development',
          physicalAddress: org?.senderCompanyDetails?.physicalAddress || org?.address,
          optOutFooter:
            org?.senderCompanyDetails?.optOutFooter ||
            'If you prefer not to receive further messages from us, please let us know or use the unsubscribe link.',
        },
      });

      sendSuccess(res, generated);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/generate-keywords',
  requirePermission('ai:run'),
  validateBody(
    z.object({
      productId: z.string().optional(),
      productName: z.string().optional(),
      offeringType: z.enum(['product', 'service']).default('product'),
      category: z.string().optional().default('General'),
      country: z.string().optional(),
      state: z.string().optional(),
      city: z.string().optional(),
      buyerCategory: z.string().optional(),
      contactDesignation: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      let productName = req.body.productName;
      let offeringType = req.body.offeringType;
      let category = req.body.category;

      if (req.body.productId) {
        const product = await Product.findOne({
          _id: req.body.productId,
          organizationId: req.auth!.organizationId,
        }).lean();
        if (product) {
          productName = product.name;
          offeringType = product.offeringType;
          category = product.category;
        }
      }

      if (!productName) {
        throw Errors.badRequest('Provide either productId or productName');
      }

      const geminiApiKey = await getOrgGeminiKey(req.auth!.organizationId);
      const result = await generateSearchKeywordsWithAI({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        geminiApiKey,
        productName,
        offeringType,
        category,
        country: req.body.country,
        state: req.body.state,
        city: req.body.city,
        buyerCategory: req.body.buyerCategory,
        contactDesignation: req.body.contactDesignation,
      });

      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
