import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  BUYER_CATEGORIES,
  EMAIL_VALIDATION_STATUSES,
  LEAD_PRIORITIES,
  LEAD_STATUSES,
} from '@gbf/shared';
import { requireAuth, requirePermission } from '../middleware/auth';
import { uploadSpreadsheet } from '../middleware/upload';
import { validateBody } from '../middleware/validate';
import {
  Buyer,
  BuyerSource,
  EmailHistory,
  EmailValidation,
  Organization,
  Product,
} from '../models';
import { generateRandomToken } from '../config/crypto';
import { logActivity, logAudit } from '../services/auditService';
import {
  findDuplicateBuyers,
  mergeBuyers,
  upsertCompanyForBuyer,
} from '../services/dedupService';
import {
  executeMappedImport,
  exportBuyersWorkbook,
  generateImportTemplateBuffer,
  parseImportFileOrText,
} from '../services/excelService';
import { calculateLeadScore } from '../services/leadScoringService';
import { normalizePhoneNumber } from '../services/phoneService';
import { extractPublicWebsiteInfo } from '../services/websiteExtractorService';
import { Errors } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import {
  escapeRegex,
  normalizeCompanyName,
  normalizeDomain,
  normalizeEmail,
} from '../utils/sanitize';

const router = Router();
router.use(requireAuth);

const createBuyerSchema = z.object({
  companyName: z.string().min(1).max(220),
  contactName: z.string().max(140).optional(),
  designation: z.string().max(140).optional(),
  industry: z.string().max(120).optional(),
  companySize: z.string().max(60).optional(),
  buyerType: z.enum(BUYER_CATEGORIES).optional().default('Unknown'),
  website: z.string().max(300).optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(50).optional(),
  country: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  city: z.string().max(100).optional(),
  address: z.string().max(300).optional(),
  postalCode: z.string().max(40).optional(),
  description: z.string().max(3000).optional(),
  relevantProducts: z.array(z.string()).optional().default([]),
  linkedinUrl: z.string().max(300).optional(),
  sourceUrl: z.string().max(400).optional(),
  dataProvider: z.string().optional().default('manual'),
  researchSource: z.string().optional().default('Company websites'),
  relevanceEvidence: z.array(z.string()).optional().default([]),
  productId: z.string().optional(),
  assignedTo: z.string().optional(),
  tags: z.array(z.string()).optional().default([]),
  notes: z.string().max(4000).optional(),
  allowDuplicate: z.boolean().optional().default(false),
});

router.get('/import/template', requirePermission('buyers:import'), async (_req, res, next) => {
  try {
    const buffer = await generateImportTemplateBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="global-buyer-finder-template.xlsx"');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/import/preview',
  requirePermission('buyers:import'),
  uploadSpreadsheet.single('file'),
  async (req, res, next) => {
    try {
      const pastedText = typeof req.body?.pastedText === 'string' ? req.body.pastedText : undefined;
      if (!req.file && !pastedText) {
        throw Errors.badRequest('Upload an .xlsx/.csv file or paste tab-separated records');
      }
      const preview = await parseImportFileOrText({
        buffer: req.file?.buffer,
        filename: req.file?.originalname,
        pastedText,
      });
      sendSuccess(res, preview);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/import',
  requirePermission('buyers:import'),
  validateBody(
    z.object({
      rows: z.array(z.record(z.string())).min(1).max(2000),
      columnMapping: z.record(z.string()),
      productId: z.string().optional(),
      assignedTo: z.string().optional(),
      defaultDataProvider: z.string().optional(),
      defaultResearchSource: z.string().optional(),
      skipDuplicates: z.boolean().optional().default(true),
    })
  ),
  async (req, res, next) => {
    try {
      const report = await executeMappedImport({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        userName: req.auth!.name,
        ...req.body,
      });
      await logActivity({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        userName: req.auth!.name,
        type: 'buyer_imported',
        title: `Imported ${report.successful} buyers (${report.duplicate} duplicates, ${report.failed} failed)`,
      });
      await logAudit({
        organizationId: req.auth!.organizationId,
        actorUserId: req.auth!.userId,
        actorEmail: req.auth!.email,
        action: 'buyers_imported',
        resourceType: 'buyer',
        details: {
          successful: report.successful,
          duplicate: report.duplicate,
          failed: report.failed,
        },
      });
      sendSuccess(res, report, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/export',
  requirePermission('buyers:export'),
  validateBody(
    z.object({
      format: z.enum(['xlsx', 'csv']).default('xlsx'),
      columns: z.array(z.string()).optional(),
      buyerIds: z.array(z.string()).optional(),
      filters: z
        .object({
          country: z.string().optional(),
          productId: z.string().optional(),
          emailStatus: z.string().optional(),
          priority: z.string().optional(),
          leadStatus: z.string().optional(),
        })
        .optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const query: Record<string, unknown> = {
        organizationId: req.auth!.organizationId,
        isMerged: false,
      };
      if (req.body.buyerIds?.length) {
        query._id = { $in: req.body.buyerIds };
      }
      if (req.body.filters?.country) query.country = req.body.filters.country;
      if (req.body.filters?.productId) query.productId = req.body.filters.productId;
      if (req.body.filters?.emailStatus) query.emailStatus = req.body.filters.emailStatus;
      if (req.body.filters?.priority) query.priority = req.body.filters.priority;
      if (req.body.filters?.leadStatus) query.leadStatus = req.body.filters.leadStatus;

      const buyers = await Buyer.find(query)
        .populate('productId', 'name')
        .sort({ leadScore: -1, createdAt: -1 })
        .limit(5000);

      const exported = await exportBuyersWorkbook({
        organizationId: req.auth!.organizationId,
        buyers: buyers as unknown as Parameters<typeof exportBuyersWorkbook>[0]['buyers'],
        columns: req.body.columns,
        format: req.body.format,
      });

      await logAudit({
        organizationId: req.auth!.organizationId,
        actorUserId: req.auth!.userId,
        actorEmail: req.auth!.email,
        action: 'buyers_exported',
        resourceType: 'buyer',
        details: { count: buyers.length, format: req.body.format },
      });

      res.setHeader('Content-Type', exported.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="global-buyers-export.${exported.extension}"`
      );
      res.send(exported.buffer);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/duplicates/check',
  requirePermission('buyers:read'),
  validateBody(
    z.object({
      companyName: z.string().min(1),
      contactName: z.string().optional(),
      email: z.string().optional(),
      phone: z.string().optional(),
      website: z.string().optional(),
      country: z.string().optional(),
      city: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const matches = await findDuplicateBuyers(req.auth!.organizationId, req.body);
      sendSuccess(res, {
        hasDuplicates: matches.length > 0,
        matches: matches.map((m) => ({
          buyer: m.buyer,
          matchType: m.matchType,
          confidence: m.confidence,
          conflictingFields: m.conflictingFields,
        })),
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/merge',
  requirePermission('buyers:merge'),
  validateBody(
    z.object({
      primaryBuyerId: z.string().min(1),
      duplicateBuyerIds: z.array(z.string().min(1)).min(1),
      fieldOverrides: z.record(z.unknown()).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const merged = await mergeBuyers({
        organizationId: req.auth!.organizationId,
        primaryBuyerId: req.body.primaryBuyerId,
        duplicateBuyerIds: req.body.duplicateBuyerIds,
        fieldOverrides: req.body.fieldOverrides,
      });

      await logActivity({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        userName: req.auth!.name,
        buyerId: merged._id.toString(),
        type: 'buyer_merged',
        title: `Merged ${req.body.duplicateBuyerIds.length} duplicate record(s) into ${merged.companyName}`,
      });

      sendSuccess(res, merged);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/extract-website',
  requirePermission('buyers:write'),
  validateBody(z.object({ url: z.string().min(3).max(300) })),
  async (req, res, next) => {
    try {
      const extracted = await extractPublicWebsiteInfo(req.body.url);
      sendSuccess(res, extracted);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/bulk',
  requirePermission('buyers:write'),
  validateBody(
    z.object({
      buyerIds: z.array(z.string()).min(1),
      action: z.enum(['update_status', 'assign', 'add_tag', 'delete']),
      leadStatus: z.enum(LEAD_STATUSES).optional(),
      assignedTo: z.string().optional(),
      tag: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const filter = {
        _id: { $in: req.body.buyerIds },
        organizationId: req.auth!.organizationId,
        isMerged: false,
      };
      let modifiedCount = 0;

      if (req.body.action === 'update_status' && req.body.leadStatus) {
        const r = await Buyer.updateMany(filter, { $set: { leadStatus: req.body.leadStatus } });
        modifiedCount = r.modifiedCount;
      } else if (req.body.action === 'assign' && req.body.assignedTo) {
        const r = await Buyer.updateMany(filter, { $set: { assignedTo: req.body.assignedTo } });
        modifiedCount = r.modifiedCount;
      } else if (req.body.action === 'add_tag' && req.body.tag) {
        const r = await Buyer.updateMany(filter, { $addToSet: { tags: req.body.tag } });
        modifiedCount = r.modifiedCount;
      } else if (req.body.action === 'delete') {
        if (!req.auth!.permissions.includes('buyers:delete')) {
          throw Errors.forbidden('Missing buyers:delete permission');
        }
        const r = await Buyer.deleteMany(filter);
        modifiedCount = r.deletedCount;
      }

      sendSuccess(res, { modifiedCount });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/', requirePermission('buyers:read'), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'createdAt';
    const sortDir = req.query.sortDir === 'asc' ? 1 : -1;

    const filter: Record<string, unknown> = {
      organizationId: req.auth!.organizationId,
      isMerged: req.query.includeMerged === 'true' ? true : false,
    };

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const rx = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [
        { companyName: rx },
        { contactName: rx },
        { email: rx },
        { city: rx },
        { country: rx },
        { buyerCode: rx },
      ];
    }
    if (typeof req.query.country === 'string' && req.query.country) {
      const list = req.query.country.split(',').map((s) => s.trim()).filter(Boolean);
      filter.country = list.length > 1 ? { $in: list } : list[0];
    }
    if (typeof req.query.buyerType === 'string' && req.query.buyerType) {
      const list = req.query.buyerType.split(',').map((s) => s.trim()).filter(Boolean);
      filter.buyerType = list.length > 1 ? { $in: list } : list[0];
    }
    if (typeof req.query.emailStatus === 'string' && req.query.emailStatus) {
      const list = req.query.emailStatus
        .split(',')
        .map((s) => s.trim())
        .filter((s) => EMAIL_VALIDATION_STATUSES.includes(s as never));
      if (list.length === 1) filter.emailStatus = list[0];
      else if (list.length > 1) filter.emailStatus = { $in: list };
    }
    if (typeof req.query.leadStatus === 'string' && req.query.leadStatus) {
      const list = req.query.leadStatus
        .split(',')
        .map((s) => s.trim())
        .filter((s) => LEAD_STATUSES.includes(s as never));
      if (list.length === 1) filter.leadStatus = list[0];
      else if (list.length > 1) filter.leadStatus = { $in: list };
    }
    if (typeof req.query.priority === 'string' && req.query.priority) {
      const list = req.query.priority
        .split(',')
        .map((s) => s.trim())
        .filter((s) => LEAD_PRIORITIES.includes(s as never));
      if (list.length === 1) filter.priority = list[0];
      else if (list.length > 1) filter.priority = { $in: list };
    }
    if (
      typeof req.query.productId === 'string' &&
      mongoose.Types.ObjectId.isValid(req.query.productId)
    ) {
      filter.productId = req.query.productId;
    }
    if (
      typeof req.query.teamMemberId === 'string' &&
      mongoose.Types.ObjectId.isValid(req.query.teamMemberId)
    ) {
      filter.assignedTo = req.query.teamMemberId;
    }
    if (typeof req.query.startDate === 'string' || typeof req.query.endDate === 'string') {
      const range: Record<string, Date> = {};
      if (typeof req.query.startDate === 'string' && req.query.startDate) {
        range.$gte = new Date(req.query.startDate);
      }
      if (typeof req.query.endDate === 'string' && req.query.endDate) {
        range.$lte = new Date(req.query.endDate);
      }
      if (Object.keys(range).length > 0) filter.createdAt = range;
    }
    if (req.query.isDemo === 'true') filter.isDemo = true;
    if (req.query.isDemo === 'false') filter.isDemo = false;

    const allowedSortFields = new Set([
      'createdAt',
      'leadScore',
      'companyName',
      'emailStatus',
      'leadStatus',
      'country',
    ]);
    const sortField = allowedSortFields.has(sortBy) ? sortBy : 'createdAt';

    const [items, total] = await Promise.all([
      Buyer.find(filter)
        .populate('productId', 'name offeringType')
        .populate('assignedTo', 'name email')
        .sort({ [sortField]: sortDir })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Buyer.countDocuments(filter),
    ]);

    sendSuccess(res, items, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requirePermission('buyers:write'),
  validateBody(createBuyerSchema),
  async (req, res, next) => {
    try {
      const org = await Organization.findById(req.auth!.organizationId).lean();
      const email = normalizeEmail(req.body.email);

      if (!req.body.allowDuplicate) {
        const dups = await findDuplicateBuyers(req.auth!.organizationId, {
          companyName: req.body.companyName,
          contactName: req.body.contactName,
          email,
          phone: req.body.phone,
          website: req.body.website,
          country: req.body.country,
          city: req.body.city,
        });
        if (dups.length > 0) {
          throw Errors.conflict('Potential duplicate buyer detected', {
            matches: dups.map((d) => ({
              existingBuyerId: d.buyer._id.toString(),
              companyName: d.buyer.companyName,
              email: d.buyer.email,
              matchType: d.matchType,
              confidence: d.confidence,
              conflictingFields: d.conflictingFields,
            })),
          });
        }
      }

      const product = req.body.productId
        ? await Product.findOne({
            _id: req.body.productId,
            organizationId: req.auth!.organizationId,
          }).lean()
        : null;

      const phoneNorm = normalizePhoneNumber(req.body.phone, req.body.country);
      const company = await upsertCompanyForBuyer(req.auth!.organizationId, {
        companyName: req.body.companyName,
        website: req.body.website,
        industry: req.body.industry,
        companySize: req.body.companySize,
        country: req.body.country,
        state: req.body.state,
        city: req.body.city,
        address: req.body.address,
        postalCode: req.body.postalCode,
        description: req.body.description,
        linkedinUrl: req.body.linkedinUrl,
      });

      const scoreRes = calculateLeadScore(
        {
          ...req.body,
          email,
          emailStatus: 'Not verified',
          phoneValid: phoneNorm.isValidFormat,
        },
        product,
        org?.scoringWeights
      );

      const buyerCode = `BUY-${Date.now().toString(36).toUpperCase()}-${generateRandomToken(2).toUpperCase()}`;
      const buyer = await Buyer.create({
        organizationId: req.auth!.organizationId,
        companyId: company._id,
        productId: product?._id,
        assignedTo: req.body.assignedTo || undefined,
        createdBy: req.auth!.userId,
        buyerCode,
        companyName: req.body.companyName,
        normalizedCompanyName:
          normalizeCompanyName(req.body.companyName) || req.body.companyName.toLowerCase(),
        contactName: req.body.contactName,
        designation: req.body.designation,
        industry: req.body.industry,
        companySize: req.body.companySize,
        buyerType: req.body.buyerType,
        website: req.body.website,
        normalizedDomain: normalizeDomain(req.body.website),
        email,
        normalizedEmail: email,
        emailStatus: 'Not verified',
        phone: req.body.phone,
        normalizedPhone: phoneNorm.normalizedPhone,
        phoneExtension: phoneNorm.extension,
        phoneCountry: phoneNorm.country,
        phoneValid: req.body.phone ? phoneNorm.isValidFormat : undefined,
        country: req.body.country,
        state: req.body.state,
        city: req.body.city,
        address: req.body.address,
        postalCode: req.body.postalCode,
        description: req.body.description,
        relevantProducts: req.body.relevantProducts,
        linkedinUrl: req.body.linkedinUrl,
        sourceUrl: req.body.sourceUrl,
        dataProvider: req.body.dataProvider,
        researchSource: req.body.researchSource,
        relevanceEvidence: req.body.relevanceEvidence,
        leadScore: scoreRes.leadScore,
        priority: scoreRes.priority,
        scoreBreakdown: scoreRes.breakdown,
        tags: req.body.tags,
        notes: req.body.notes
          ? [
              {
                authorId: req.auth!.userId,
                authorName: req.auth!.name,
                content: req.body.notes,
                createdAt: new Date(),
              },
            ]
          : [],
      });

      await BuyerSource.create({
        organizationId: req.auth!.organizationId,
        buyerId: buyer._id,
        dataProvider: req.body.dataProvider,
        researchSource: req.body.researchSource,
        sourceUrl: req.body.sourceUrl,
        collectedBy: req.auth!.userId,
      });

      await logActivity({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        userName: req.auth!.name,
        buyerId: buyer._id.toString(),
        type: 'buyer_created',
        title: `Added buyer ${buyer.companyName}`,
        description: `Source: ${req.body.researchSource || req.body.dataProvider}`,
      });

      sendSuccess(res, buyer, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id', requirePermission('buyers:read'), async (req, res, next) => {
  try {
    const buyer = await Buyer.findOne({
      _id: req.params.id,
      organizationId: req.auth!.organizationId,
    })
      .populate('productId', 'name offeringType category')
      .populate('assignedTo', 'name email role')
      .lean();
    if (!buyer) throw Errors.notFound('Buyer not found');

    const [sources, emailHistory, validations] = await Promise.all([
      BuyerSource.find({ organizationId: req.auth!.organizationId, buyerId: buyer._id })
        .sort({ collectedAt: -1 })
        .lean(),
      EmailHistory.find({ organizationId: req.auth!.organizationId, buyerId: buyer._id })
        .sort({ createdAt: -1 })
        .lean(),
      EmailValidation.find({ organizationId: req.auth!.organizationId, buyerId: buyer._id })
        .sort({ verifiedAt: -1 })
        .limit(10)
        .lean(),
    ]);

    sendSuccess(res, { buyer, sources, emailHistory, validations });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id',
  requirePermission('buyers:write'),
  validateBody(
    z.object({
      companyName: z.string().min(1).max(220).optional(),
      contactName: z.string().max(140).optional(),
      designation: z.string().max(140).optional(),
      industry: z.string().max(120).optional(),
      buyerType: z.enum(BUYER_CATEGORIES).optional(),
      website: z.string().max(300).optional(),
      email: z.string().email().optional().or(z.literal('')),
      phone: z.string().max(50).optional(),
      country: z.string().max(100).optional(),
      state: z.string().max(100).optional(),
      city: z.string().max(100).optional(),
      address: z.string().max(300).optional(),
      postalCode: z.string().max(40).optional(),
      description: z.string().max(3000).optional(),
      linkedinUrl: z.string().max(300).optional(),
      sourceUrl: z.string().max(400).optional(),
      leadStatus: z.enum(LEAD_STATUSES).optional(),
      assignedTo: z.string().nullable().optional(),
      productId: z.string().nullable().optional(),
      tags: z.array(z.string()).optional(),
      relevantProducts: z.array(z.string()).optional(),
      relevanceEvidence: z.array(z.string()).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const buyer = await Buyer.findOne({
        _id: req.params.id,
        organizationId: req.auth!.organizationId,
        isMerged: false,
      });
      if (!buyer) throw Errors.notFound('Buyer not found');

      const prevStatus = buyer.leadStatus;
      Object.assign(buyer, req.body);

      if (req.body.companyName) {
        buyer.normalizedCompanyName =
          normalizeCompanyName(req.body.companyName) || req.body.companyName.toLowerCase();
      }
      if (req.body.email !== undefined) {
        buyer.normalizedEmail = normalizeEmail(req.body.email);
      }
      if (req.body.website !== undefined) {
        buyer.normalizedDomain = normalizeDomain(req.body.website);
      }
      if (req.body.phone !== undefined) {
        const phoneNorm = normalizePhoneNumber(req.body.phone, buyer.country);
        buyer.normalizedPhone = phoneNorm.normalizedPhone;
        buyer.phoneExtension = phoneNorm.extension;
        buyer.phoneCountry = phoneNorm.country;
        buyer.phoneValid = req.body.phone ? phoneNorm.isValidFormat : undefined;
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

      if (req.body.leadStatus && req.body.leadStatus !== prevStatus) {
        await logActivity({
          organizationId: req.auth!.organizationId,
          userId: req.auth!.userId,
          userName: req.auth!.name,
          buyerId: buyer._id.toString(),
          type: 'status_changed',
          title: `${buyer.companyName} moved from ${prevStatus} to ${req.body.leadStatus}`,
        });
      }

      sendSuccess(res, buyer);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/notes',
  requirePermission('buyers:write'),
  validateBody(z.object({ content: z.string().min(1).max(4000) })),
  async (req, res, next) => {
    try {
      const buyer = await Buyer.findOneAndUpdate(
        { _id: req.params.id, organizationId: req.auth!.organizationId },
        {
          $push: {
            notes: {
              authorId: req.auth!.userId,
              authorName: req.auth!.name,
              content: req.body.content,
              createdAt: new Date(),
            },
          },
        },
        { new: true }
      );
      if (!buyer) throw Errors.notFound('Buyer not found');

      await logActivity({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        userName: req.auth!.name,
        buyerId: buyer._id.toString(),
        type: 'note_added',
        title: `Added note on ${buyer.companyName}`,
      });

      sendSuccess(res, buyer.notes, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:id', requirePermission('buyers:delete'), async (req, res, next) => {
  try {
    const deleted = await Buyer.findOneAndDelete({
      _id: req.params.id,
      organizationId: req.auth!.organizationId,
    });
    if (!deleted) throw Errors.notFound('Buyer not found');
    await logAudit({
      organizationId: req.auth!.organizationId,
      actorUserId: req.auth!.userId,
      actorEmail: req.auth!.email,
      action: 'buyer_deleted',
      resourceType: 'buyer',
      resourceId: String(req.params.id),
    });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
