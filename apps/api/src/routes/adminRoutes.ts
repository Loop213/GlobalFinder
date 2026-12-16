import { Router } from 'express';
import { z } from 'zod';
import { USER_ROLES } from '@gbf/shared';
import { requireAuth, requirePermission, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  ApiUsageLog,
  AuditLog,
  Organization,
  Role,
  Subscription,
  SuppressionList,
  User,
} from '../models';
import { inviteOrgMember } from '../services/authService';
import { getFailedJobsSnapshot } from '../services/queueService';
import { Errors } from '../utils/errors';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(requireAuth);

router.get('/team', requirePermission('team:manage'), async (req, res, next) => {
  try {
    const members = await User.find({
      organizationId: req.auth!.organizationId,
      deletedAt: { $exists: false },
    })
      .select('name email role isActive emailVerified lastLoginAt createdAt')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, members);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/team/invite',
  requirePermission('team:manage'),
  validateBody(
    z.object({
      name: z.string().min(2).max(120),
      email: z.string().email(),
      role: z.enum(USER_ROLES),
      password: z.string().min(8).max(128),
    })
  ),
  async (req, res, next) => {
    try {
      const created = await inviteOrgMember({
        organizationId: req.auth!.organizationId,
        actorUserId: req.auth!.userId,
        ...req.body,
      });
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/team/:id',
  requirePermission('team:manage'),
  validateBody(
    z.object({
      role: z.enum(USER_ROLES).optional(),
      isActive: z.boolean().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      if (req.body.role === 'super_admin' && req.auth!.role !== 'super_admin') {
        throw Errors.forbidden('Only Super Admin can assign super_admin role');
      }
      const updated = await User.findOneAndUpdate(
        { _id: req.params.id, organizationId: req.auth!.organizationId },
        { $set: req.body },
        { new: true }
      ).select('name email role isActive');
      if (!updated) throw Errors.notFound('Team member not found');

      await AuditLog.create({
        organizationId: req.auth!.organizationId,
        actorUserId: req.auth!.userId,
        actorEmail: req.auth!.email,
        action: 'team_member_updated',
        resourceType: 'user',
        resourceId: req.params.id,
        details: req.body,
      });

      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/organization', requirePermission('analytics:read'), async (req, res, next) => {
  try {
    const org = await Organization.findById(req.auth!.organizationId).lean();
    if (!org) throw Errors.notFound('Organization not found');
    sendSuccess(res, org);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/organization',
  requirePermission('admin:org'),
  validateBody(
    z.object({
      name: z.string().min(2).max(140).optional(),
      industry: z.string().optional(),
      website: z.string().optional(),
      country: z.string().optional(),
      address: z.string().optional(),
      senderCompanyDetails: z
        .object({
          legalName: z.string().optional(),
          senderName: z.string().optional(),
          senderTitle: z.string().optional(),
          physicalAddress: z.string().optional(),
          optOutFooter: z.string().optional(),
        })
        .optional(),
      scoringWeights: z
        .object({
          productRelevance: z.coerce.number().min(0).max(100),
          buyerCategoryMatch: z.coerce.number().min(0).max(100),
          verifiedContact: z.coerce.number().min(0).max(100),
          targetCountryMatch: z.coerce.number().min(0).max(100),
          companyCredibility: z.coerce.number().min(0).max(100),
          purchasingEvidence: z.coerce.number().min(0).max(100),
        })
        .optional(),
      complianceSettings: z
        .object({
          gdprEnabled: z.boolean().optional(),
          canSpamFooterRequired: z.boolean().optional(),
          dataRetentionDays: z.coerce.number().min(30).max(3650).optional(),
          requireCampaignApproval: z.boolean().optional(),
          dailySendLimit: z.coerce.number().min(1).max(2000).optional(),
        })
        .optional(),
      customCategories: z.array(z.string()).optional(),
      customCountries: z.array(z.string()).optional(),
      customIndustries: z.array(z.string()).optional(),
      demoModeEnabled: z.boolean().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const updated = await Organization.findByIdAndUpdate(
        req.auth!.organizationId,
        { $set: req.body },
        { new: true }
      ).lean();
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/roles', requirePermission('team:manage'), async (_req, res, next) => {
  try {
    const roles = await Role.find({}).lean();
    sendSuccess(res, roles);
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', requirePermission('admin:org'), async (req, res, next) => {
  try {
    const filter =
      req.auth!.role === 'super_admin' && req.query.allOrgs === 'true'
        ? {}
        : { organizationId: req.auth!.organizationId };
    const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    sendSuccess(res, logs);
  } catch (err) {
    next(err);
  }
});

router.get('/api-usage', requirePermission('admin:org'), async (req, res, next) => {
  try {
    const logs = await ApiUsageLog.find({ organizationId: req.auth!.organizationId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    sendSuccess(res, logs);
  } catch (err) {
    next(err);
  }
});

router.get('/failed-jobs', requirePermission('admin:org'), async (_req, res) => {
  sendSuccess(res, getFailedJobsSnapshot());
});

router.get('/suppression', requirePermission('admin:org'), async (req, res, next) => {
  try {
    const items = await SuppressionList.find({ organizationId: req.auth!.organizationId })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/suppression',
  requirePermission('admin:org'),
  validateBody(
    z.object({
      email: z.string().email().optional(),
      domain: z.string().optional(),
      reason: z
        .enum(['unsubscribed', 'hard_bounce', 'invalid_email', 'manual_opt_out', 'complaint'])
        .default('manual_opt_out'),
      notes: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      if (!req.body.email && !req.body.domain) {
        throw Errors.badRequest('Provide either email or domain');
      }
      const created = await SuppressionList.create({
        organizationId: req.auth!.organizationId,
        email: req.body.email?.toLowerCase(),
        domain: req.body.domain?.toLowerCase(),
        reason: req.body.reason,
        notes: req.body.notes,
        addedBy: req.auth!.userId,
      });
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/suppression/:id', requirePermission('admin:org'), async (req, res, next) => {
  try {
    await SuppressionList.deleteOne({
      _id: req.params.id,
      organizationId: req.auth!.organizationId,
    });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

router.get('/subscription', requirePermission('admin:org'), async (req, res, next) => {
  try {
    const sub = await Subscription.findOne({ organizationId: req.auth!.organizationId }).lean();
    sendSuccess(res, sub);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/subscription',
  requireRole('super_admin', 'org_admin'),
  validateBody(
    z.object({
      plan: z.enum(['starter', 'growth', 'enterprise']).optional(),
      features: z
        .object({
          apiDiscovery: z.boolean().optional(),
          aiClassification: z.boolean().optional(),
          gmailCampaigns: z.boolean().optional(),
          bulkVerification: z.boolean().optional(),
          advancedExports: z.boolean().optional(),
        })
        .optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const updated = await Subscription.findOneAndUpdate(
        { organizationId: req.auth!.organizationId },
        { $set: req.body },
        { new: true, upsert: true }
      ).lean();
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/organizations', requireRole('super_admin'), async (_req, res, next) => {
  try {
    const orgs = await Organization.find({}).sort({ createdAt: -1 }).lean();
    sendSuccess(res, orgs);
  } catch (err) {
    next(err);
  }
});

export default router;
