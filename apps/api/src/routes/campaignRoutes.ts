import { Router } from 'express';
import { z } from 'zod';
import { EMAIL_TEMPLATE_TYPES } from '@gbf/shared';
import { requireAuth, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  Buyer,
  Campaign,
  CampaignRecipient,
  EmailHistory,
  EmailTemplate,
  Organization,
  Product,
  SuppressionList,
} from '../models';
import { logActivity, logAudit } from '../services/auditService';
import { sendOrDraftBuyerEmail } from '../services/gmailService';
import { enqueueJob } from '../services/queueService';
import { Errors } from '../utils/errors';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(requireAuth);

function renderTemplateTokens(
  text: string,
  buyer: { companyName: string; contactName?: string; country?: string; buyerType?: string },
  product?: { name?: string } | null
): string {
  return text
    .replace(/\{\{companyName\}\}/gi, buyer.companyName || '')
    .replace(/\{\{contactName\}\}/gi, buyer.contactName || 'Team')
    .replace(/\{\{country\}\}/gi, buyer.country || '')
    .replace(/\{\{buyerType\}\}/gi, buyer.buyerType || 'partner')
    .replace(/\{\{productName\}\}/gi, product?.name || '');
}

// --- Email Templates ---
router.get('/templates', requirePermission('campaigns:read'), async (req, res, next) => {
  try {
    const templates = await EmailTemplate.find({
      organizationId: req.auth!.organizationId,
    })
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, templates);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/templates',
  requirePermission('campaigns:write'),
  validateBody(
    z.object({
      name: z.string().min(2).max(140),
      templateType: z.enum(EMAIL_TEMPLATE_TYPES),
      language: z.string().default('English'),
      tone: z.enum(['professional', 'consultative', 'concise', 'warm']).default('professional'),
      length: z.enum(['short', 'medium', 'detailed']).default('medium'),
      subject: z.string().min(2).max(240),
      bodyText: z.string().min(10),
      bodyHtml: z.string().optional(),
      variables: z.array(z.string()).optional().default([]),
    })
  ),
  async (req, res, next) => {
    try {
      const bodyHtml =
        req.body.bodyHtml ||
        req.body.bodyText
          .split('\n')
          .map((l: string) => (l.trim() ? `<p>${l}</p>` : '<br/>'))
          .join('\n');

      const tpl = await EmailTemplate.create({
        ...req.body,
        bodyHtml,
        organizationId: req.auth!.organizationId,
        createdBy: req.auth!.userId,
      });
      sendSuccess(res, tpl, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/templates/:id', requirePermission('campaigns:write'), async (req, res, next) => {
  try {
    const deleted = await EmailTemplate.findOneAndDelete({
      _id: req.params.id,
      organizationId: req.auth!.organizationId,
    });
    if (!deleted) throw Errors.notFound('Template not found');
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

// --- Individual Send / Draft ---
router.post(
  '/send-individual',
  requirePermission('campaigns:send'),
  validateBody(
    z.object({
      buyerId: z.string().min(1),
      subject: z.string().min(2).max(240),
      bodyText: z.string().min(5),
      bodyHtml: z.string().optional(),
      attachmentIds: z.array(z.string()).optional().default([]),
      mode: z.enum(['send', 'draft']).default('send'),
    })
  ),
  async (req, res, next) => {
    try {
      const bodyHtml =
        req.body.bodyHtml ||
        req.body.bodyText
          .split('\n')
          .map((l: string) => (l.trim() ? `<p>${l}</p>` : '<br/>'))
          .join('\n');

      const record = await sendOrDraftBuyerEmail({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        userName: req.auth!.name,
        buyerId: req.body.buyerId,
        subject: req.body.subject,
        bodyHtml,
        bodyText: req.body.bodyText,
        attachmentIds: req.body.attachmentIds,
        mode: req.body.mode,
      });
      sendSuccess(res, record, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/email-history', requirePermission('campaigns:read'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { organizationId: req.auth!.organizationId };
    if (typeof req.query.buyerId === 'string' && req.query.buyerId) filter.buyerId = req.query.buyerId;
    if (typeof req.query.campaignId === 'string' && req.query.campaignId)
      filter.campaignId = req.query.campaignId;
    if (typeof req.query.status === 'string' && req.query.status) {
      const list = req.query.status.split(',').map((s) => s.trim()).filter(Boolean);
      filter.status = list.length > 1 ? { $in: list } : list[0];
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const q = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(q, 'i');
      filter.$or = [{ recipientEmail: rx }, { subject: rx }];
    }

    const history = await EmailHistory.find(filter)
      .populate('buyerId', 'companyName contactName email country')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    sendSuccess(res, history);
  } catch (err) {
    next(err);
  }
});

// --- Campaigns ---
router.get('/', requirePermission('campaigns:read'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { organizationId: req.auth!.organizationId };
    if (typeof req.query.status === 'string' && req.query.status) {
      const list = req.query.status.split(',').map((s) => s.trim()).filter(Boolean);
      filter.status = list.length > 1 ? { $in: list } : list[0];
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const q = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.name = new RegExp(q, 'i');
    }
    const campaigns = await Campaign.find(filter)
      .populate('productId', 'name offeringType')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, campaigns);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requirePermission('campaigns:write'),
  validateBody(
    z.object({
      name: z.string().min(2).max(180),
      productId: z.string().min(1),
      templateId: z.string().optional(),
      buyerIds: z.array(z.string()).min(1),
      subject: z.string().min(2).max(240),
      bodyText: z.string().min(10),
      bodyHtml: z.string().optional(),
      attachmentIds: z.array(z.string()).optional().default([]),
      catalogueLink: z.string().optional(),
      scheduledFor: z.string().datetime().optional(),
      sendingLimits: z
        .object({
          dailyLimit: z.coerce.number().min(1).max(500).default(100),
          delayBetweenEmailsSec: z.coerce.number().min(1).max(3600).default(30),
          respectRecipientTimezone: z.boolean().default(true),
          sendWindowStartHour: z.coerce.number().min(0).max(23).default(8),
          sendWindowEndHour: z.coerce.number().min(0).max(23).default(18),
        })
        .optional(),
      followUpConfig: z
        .object({
          enabled: z.boolean().default(false),
          delayDays: z.coerce.number().min(1).max(30).default(4),
          subject: z.string().optional(),
          bodyText: z.string().optional(),
        })
        .optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const product = await Product.findOne({
        _id: req.body.productId,
        organizationId: req.auth!.organizationId,
      }).lean();
      if (!product) throw Errors.notFound('Selected product not found');

      // Filter qualified & non-suppressed recipients
      const [buyers, suppressedList] = await Promise.all([
        Buyer.find({
          _id: { $in: req.body.buyerIds },
          organizationId: req.auth!.organizationId,
          isMerged: false,
          email: { $exists: true, $ne: '' },
          emailStatus: { $ne: 'Invalid' },
          leadStatus: { $nin: ['Unsubscribed', 'Not Interested'] },
        }).lean(),
        SuppressionList.find({ organizationId: req.auth!.organizationId }).lean(),
      ]);

      const suppressedEmails = new Set(suppressedList.map((s) => s.email).filter(Boolean));
      const suppressedDomains = new Set(suppressedList.map((s) => s.domain).filter(Boolean));

      const eligible = buyers.filter((b) => {
        const em = (b.normalizedEmail || b.email || '').toLowerCase();
        const dom = em.split('@')[1];
        return em && !suppressedEmails.has(em) && (!dom || !suppressedDomains.has(dom));
      });

      if (eligible.length === 0) {
        throw Errors.badRequest(
          'No eligible buyers remained after excluding invalid emails and suppressed contacts.'
        );
      }

      const bodyHtml =
        req.body.bodyHtml ||
        req.body.bodyText
          .split('\n')
          .map((l: string) => (l.trim() ? `<p>${l}</p>` : '<br/>'))
          .join('\n');

      const campaign = await Campaign.create({
        organizationId: req.auth!.organizationId,
        createdBy: req.auth!.userId,
        name: req.body.name,
        productId: product._id,
        templateId: req.body.templateId || undefined,
        subject: req.body.subject,
        bodyText: req.body.bodyText,
        bodyHtml,
        attachmentIds: req.body.attachmentIds,
        catalogueLink: req.body.catalogueLink,
        status: 'draft',
        scheduledFor: req.body.scheduledFor ? new Date(req.body.scheduledFor) : undefined,
        sendingLimits: req.body.sendingLimits,
        followUpConfig: req.body.followUpConfig,
        metrics: {
          totalRecipients: eligible.length,
          queued: 0,
          sent: 0,
          failed: 0,
          bounced: 0,
          replied: 0,
          unsubscribed: 0,
        },
      });

      for (const buyer of eligible) {
        const email = (buyer.normalizedEmail || buyer.email || '').toLowerCase();
        const subj = renderTemplateTokens(req.body.subject, buyer, product);
        const text = renderTemplateTokens(req.body.bodyText, buyer, product);
        const html = renderTemplateTokens(bodyHtml, buyer, product);
        await CampaignRecipient.create({
          organizationId: req.auth!.organizationId,
          campaignId: campaign._id,
          buyerId: buyer._id,
          email,
          normalizedEmail: email,
          step: 1,
          idempotencyKey: `${campaign._id.toString()}:${buyer._id.toString()}:1`,
          personalizedSubject: subj,
          personalizedBodyText: text,
          personalizedBodyHtml: html,
          status: 'pending',
        });
      }

      sendSuccess(
        res,
        {
          campaign,
          eligibleCount: eligible.length,
          excludedCount: req.body.buyerIds.length - eligible.length,
        },
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id', requirePermission('campaigns:read'), async (req, res, next) => {
  try {
    const campaign = await Campaign.findOne({
      _id: req.params.id,
      organizationId: req.auth!.organizationId,
    })
      .populate('productId', 'name')
      .lean();
    if (!campaign) throw Errors.notFound('Campaign not found');

    const recipients = await CampaignRecipient.find({
      campaignId: campaign._id,
      organizationId: req.auth!.organizationId,
    })
      .populate('buyerId', 'companyName contactName country buyerType leadStatus')
      .lean();

    sendSuccess(res, { campaign, recipients });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/approve', requirePermission('campaigns:approve'), async (req, res, next) => {
  try {
    const campaign = await Campaign.findOneAndUpdate(
      {
        _id: req.params.id,
        organizationId: req.auth!.organizationId,
        status: 'draft',
      },
      {
        $set: {
          status: 'approved',
          approvedBy: req.auth!.userId,
          approvedAt: new Date(),
        },
      },
      { new: true }
    );
    if (!campaign) throw Errors.notFound('Draft campaign not found');

    await logAudit({
      organizationId: req.auth!.organizationId,
      actorUserId: req.auth!.userId,
      actorEmail: req.auth!.email,
      action: 'campaign_approved',
      resourceType: 'campaign',
      resourceId: campaign._id.toString(),
    });

    sendSuccess(res, campaign);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/start', requirePermission('campaigns:send'), async (req, res, next) => {
  try {
    const org = await Organization.findById(req.auth!.organizationId).lean();
    const campaign = await Campaign.findOne({
      _id: req.params.id,
      organizationId: req.auth!.organizationId,
    });
    if (!campaign) throw Errors.notFound('Campaign not found');

    if (org?.complianceSettings?.requireCampaignApproval && campaign.status === 'draft') {
      throw Errors.badRequest('Campaign must be reviewed and approved before starting');
    }
    if (!['approved', 'paused', 'scheduled'].includes(campaign.status)) {
      throw Errors.badRequest(`Campaign cannot be started from status "${campaign.status}"`);
    }

    if (!org?.gmailIntegration?.connected) {
      throw Errors.badRequest('Connect a Gmail account in Integrations before starting a campaign.');
    }

    const recipients = await CampaignRecipient.find({
      campaignId: campaign._id,
      organizationId: req.auth!.organizationId,
      status: 'pending',
      step: 1,
    }).limit(campaign.sendingLimits?.dailyLimit || 100);

    campaign.status = 'running';
    campaign.startedAt = campaign.startedAt || new Date();
    campaign.metrics.queued += recipients.length;
    await campaign.save();

    const delayMsBase = (campaign.sendingLimits?.delayBetweenEmailsSec || 10) * 1000;
    for (let i = 0; i < recipients.length; i++) {
      const r = recipients[i];
      r.status = 'queued';
      await r.save();
      await enqueueJob(
        'campaign-outreach',
        r.idempotencyKey,
        {
          organizationId: req.auth!.organizationId,
          campaignId: campaign._id.toString(),
          recipientRecordId: r._id.toString(),
          userId: req.auth!.userId,
          userName: req.auth!.name,
        },
        { delayMs: i === 0 ? 0 : i * Math.min(delayMsBase, 5000) }
      );
    }

    await logActivity({
      organizationId: req.auth!.organizationId,
      userId: req.auth!.userId,
      userName: req.auth!.name,
      campaignId: campaign._id.toString(),
      type: 'campaign_started',
      title: `Started campaign "${campaign.name}" (${recipients.length} recipients queued)`,
    });

    sendSuccess(res, campaign);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/pause', requirePermission('campaigns:send'), async (req, res, next) => {
  try {
    const campaign = await Campaign.findOneAndUpdate(
      { _id: req.params.id, organizationId: req.auth!.organizationId, status: 'running' },
      { $set: { status: 'paused', pausedAt: new Date() } },
      { new: true }
    );
    if (!campaign) throw Errors.notFound('Running campaign not found');
    sendSuccess(res, campaign);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/resume', requirePermission('campaigns:send'), async (req, res, next) => {
  try {
    const campaign = await Campaign.findOneAndUpdate(
      { _id: req.params.id, organizationId: req.auth!.organizationId, status: 'paused' },
      { $set: { status: 'running' } },
      { new: true }
    );
    if (!campaign) throw Errors.notFound('Paused campaign not found');
    sendSuccess(res, campaign);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', requirePermission('campaigns:send'), async (req, res, next) => {
  try {
    const campaign = await Campaign.findOneAndUpdate(
      {
        _id: req.params.id,
        organizationId: req.auth!.organizationId,
        status: { $in: ['draft', 'approved', 'scheduled', 'running', 'paused'] },
      },
      { $set: { status: 'cancelled', cancelledAt: new Date() } },
      { new: true }
    );
    if (!campaign) throw Errors.notFound('Campaign not found');

    await CampaignRecipient.updateMany(
      { campaignId: campaign._id, status: { $in: ['pending', 'queued'] } },
      { $set: { status: 'cancelled' } }
    );

    sendSuccess(res, campaign);
  } catch (err) {
    next(err);
  }
});

export default router;
