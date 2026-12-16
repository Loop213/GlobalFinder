import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { authRateLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import { Organization, User } from '../models';
import {
  loginWithGoogleIdToken,
  loginWithPassword,
  logoutUser,
  refreshSession,
  registerUser,
  requestPasswordReset,
  resetPassword,
  verifyEmailToken,
} from '../services/authService';
import { logAudit } from '../services/auditService';
import { sendSuccess } from '../utils/response';
import { Errors } from '../utils/errors';
import { ROLE_PERMISSIONS } from '@gbf/shared';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  organizationName: z.string().min(2).max(140),
  industry: z.string().optional(),
  country: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/register', authRateLimiter, validateBody(registerSchema), async (req, res, next) => {
  try {
    const result = await registerUser({ ...req.body, ipAddress: req.ip });
    sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
});

router.post('/login', authRateLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const result = await loginWithPassword({ ...req.body, ipAddress: req.ip });
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/google',
  authRateLimiter,
  validateBody(z.object({ idToken: z.string().min(10), organizationName: z.string().optional() })),
  async (req, res, next) => {
    try {
      const result = await loginWithGoogleIdToken({ ...req.body, ipAddress: req.ip });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/verify-email',
  validateBody(z.object({ token: z.string().min(8) })),
  async (req, res, next) => {
    try {
      await verifyEmailToken(req.body.token);
      sendSuccess(res, { verified: true });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/forgot-password',
  authRateLimiter,
  validateBody(z.object({ email: z.string().email() })),
  async (req, res, next) => {
    try {
      const result = await requestPasswordReset(req.body.email);
      sendSuccess(res, {
        message: 'If the email exists, a password reset instruction has been generated.',
        ...result,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/reset-password',
  authRateLimiter,
  validateBody(z.object({ token: z.string().min(8), newPassword: z.string().min(8).max(128) })),
  async (req, res, next) => {
    try {
      await resetPassword(req.body.token, req.body.newPassword);
      sendSuccess(res, { reset: true });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/refresh',
  validateBody(z.object({ refreshToken: z.string().min(10) })),
  async (req, res, next) => {
    try {
      const tokens = await refreshSession(req.body.refreshToken);
      sendSuccess(res, { tokens });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await logoutUser(req.auth!.userId, req.body?.refreshToken);
    await logAudit({
      organizationId: req.auth!.organizationId,
      actorUserId: req.auth!.userId,
      actorEmail: req.auth!.email,
      action: 'logout',
      resourceType: 'auth',
      ipAddress: req.ip,
    });
    sendSuccess(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.auth!.userId).lean();
    if (!user) throw Errors.notFound('User not found');
    const org = await Organization.findById(user.organizationId).lean();
    sendSuccess(res, {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      jobTitle: user.jobTitle,
      phone: user.phone,
      timezone: user.timezone,
      avatarUrl: user.avatarUrl,
      emailVerified: user.emailVerified,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      organizationId: user.organizationId.toString(),
      organizationName: org?.name || '',
      demoModeEnabled: org?.demoModeEnabled || false,
      permissions: ROLE_PERMISSIONS[user.role],
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/me',
  requireAuth,
  validateBody(
    z.object({
      name: z.string().min(2).max(120).optional(),
      jobTitle: z.string().max(120).optional(),
      phone: z.string().max(40).optional(),
      timezone: z.string().max(64).optional(),
      avatarUrl: z.string().max(500).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const updated = await User.findByIdAndUpdate(
        req.auth!.userId,
        { $set: req.body },
        { new: true }
      ).lean();
      await logAudit({
        organizationId: req.auth!.organizationId,
        actorUserId: req.auth!.userId,
        actorEmail: req.auth!.email,
        action: 'profile_updated',
        resourceType: 'user',
        resourceId: req.auth!.userId,
        ipAddress: req.ip,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/change-password',
  requireAuth,
  validateBody(
    z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8).max(128),
    })
  ),
  async (req, res, next) => {
    try {
      const user = await User.findById(req.auth!.userId).select('+passwordHash');
      if (!user || !user.passwordHash) {
        throw Errors.badRequest('Password login is not enabled for this account');
      }
      const matches = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
      if (!matches) {
        throw Errors.unauthorized('Current password is incorrect');
      }
      user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
      user.refreshTokenHashes = [];
      await user.save();

      await logAudit({
        organizationId: req.auth!.organizationId,
        actorUserId: req.auth!.userId,
        actorEmail: req.auth!.email,
        action: 'password_changed',
        resourceType: 'user',
        resourceId: req.auth!.userId,
        ipAddress: req.ip,
      });

      sendSuccess(res, { updated: true });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/me', requireAuth, async (req, res, next) => {
  try {
    await User.updateOne(
      { _id: req.auth!.userId },
      {
        $set: {
          isActive: false,
          deletedAt: new Date(),
          refreshTokenHashes: [],
          email: `deleted-${req.auth!.userId}@deleted.local`,
          name: 'Deleted User',
        },
      }
    );
    await logAudit({
      organizationId: req.auth!.organizationId,
      actorUserId: req.auth!.userId,
      action: 'account_deleted',
      resourceType: 'user',
      resourceId: req.auth!.userId,
      ipAddress: req.ip,
    });
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
