import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { ROLE_PERMISSIONS, USER_ROLES, UserRole } from '@gbf/shared';
import { env } from '../config/env';
import { generateRandomToken, hashToken } from '../config/crypto';
import {
  AuditLog,
  IUser,
  Organization,
  Role,
  Subscription,
  User,
} from '../models';
import { signAccessToken, signRefreshToken, JwtPayload } from '../middleware/auth';
import { Errors } from '../utils/errors';
import { logAudit } from './auditService';

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'org'
  );
}

export async function ensureSystemRoles(): Promise<void> {
  for (const roleName of USER_ROLES) {
    await Role.updateOne(
      { name: roleName, organizationId: { $exists: false } },
      {
        $setOnInsert: {
          name: roleName,
          displayName: roleName
            .split('_')
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' '),
          permissions: ROLE_PERMISSIONS[roleName],
          isSystem: true,
        },
      },
      { upsert: true }
    );
  }
}

async function issueAuthTokens(user: IUser) {
  const accessToken = signAccessToken({
    sub: user._id.toString(),
    org: user.organizationId.toString(),
    role: user.role,
    email: user.email,
  });
  const refreshToken = signRefreshToken({
    sub: user._id.toString(),
    org: user.organizationId.toString(),
    role: user.role,
    email: user.email,
  });

  await User.updateOne(
    { _id: user._id },
    {
      $push: { refreshTokenHashes: { $each: [hashToken(refreshToken)], $slice: -5 } },
      $set: { lastLoginAt: new Date() },
    }
  );

  return { accessToken, refreshToken };
}

export async function registerUser(params: {
  name: string;
  email: string;
  password: string;
  organizationName: string;
  industry?: string;
  country?: string;
  ipAddress?: string;
}) {
  const email = params.email.trim().toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    throw Errors.conflict('An account with this email already exists');
  }

  await ensureSystemRoles();
  const orgAdminRole = await Role.findOne({ name: 'org_admin', organizationId: { $exists: false } });

  const baseSlug = slugify(params.organizationName);
  const slug = `${baseSlug}-${generateRandomToken(3)}`;
  const org = await Organization.create({
    name: params.organizationName.trim(),
    slug,
    industry: params.industry,
    country: params.country,
    senderCompanyDetails: {
      legalName: params.organizationName.trim(),
      senderName: params.name.trim(),
    },
  });

  await Subscription.create({
    organizationId: org._id,
    plan: 'growth',
    status: 'active',
  });

  const passwordHash = await bcrypt.hash(params.password, 12);
  const verificationToken = generateRandomToken(24);

  const user = await User.create({
    organizationId: org._id,
    name: params.name.trim(),
    email,
    passwordHash,
    role: 'org_admin',
    roleId: orgAdminRole?._id,
    emailVerified: false,
    emailVerificationTokenHash: hashToken(verificationToken),
    emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  const tokens = await issueAuthTokens(user);

  await logAudit({
    organizationId: org._id.toString(),
    actorUserId: user._id.toString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'user_registered',
    resourceType: 'user',
    resourceId: user._id.toString(),
    ipAddress: params.ipAddress,
  });

  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: org._id.toString(),
      organizationName: org.name,
      emailVerified: user.emailVerified,
    },
    tokens,
    // Returned in dev/test only when SMTP is not configured
    verificationToken: env.SMTP_HOST ? undefined : verificationToken,
  };
}

export async function loginWithPassword(params: {
  email: string;
  password: string;
  ipAddress?: string;
}) {
  const email = params.email.trim().toLowerCase();
  const user = await User.findOne({ email, deletedAt: { $exists: false } }).select('+passwordHash');

  if (!user || !user.passwordHash || !user.isActive) {
    throw Errors.unauthorized('Invalid email or password');
  }

  const valid = await bcrypt.compare(params.password, user.passwordHash);
  if (!valid) {
    await logAudit({
      organizationId: user.organizationId.toString(),
      actorUserId: user._id.toString(),
      actorEmail: user.email,
      action: 'login_failed',
      resourceType: 'auth',
      status: 'failure',
      ipAddress: params.ipAddress,
    });
    throw Errors.unauthorized('Invalid email or password');
  }

  const org = await Organization.findById(user.organizationId).lean();
  if (!org || !org.isActive) {
    throw Errors.forbidden('Organization account is suspended');
  }

  const tokens = await issueAuthTokens(user);
  await logAudit({
    organizationId: user.organizationId.toString(),
    actorUserId: user._id.toString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'login_success',
    resourceType: 'auth',
    ipAddress: params.ipAddress,
  });

  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId.toString(),
      organizationName: org.name,
      emailVerified: user.emailVerified,
      permissions: ROLE_PERMISSIONS[user.role],
    },
    tokens,
  };
}

export async function loginWithGoogleIdToken(params: {
  idToken: string;
  organizationName?: string;
  ipAddress?: string;
}) {
  if (!env.GOOGLE_CLIENT_ID) {
    throw Errors.badRequest('Google Sign-In is not configured on this server (GOOGLE_CLIENT_ID missing)');
  }
  const client = new OAuth2Client(env.GOOGLE_CLIENT_ID);
  const ticket = await client.verifyIdToken({
    idToken: params.idToken,
    audience: env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();
  if (!payload || !payload.email) {
    throw Errors.unauthorized('Invalid Google ID token');
  }

  const email = payload.email.toLowerCase();
  let user = await User.findOne({ email, deletedAt: { $exists: false } });
  let org;

  if (!user) {
    const orgName = params.organizationName || `${payload.name || email.split('@')[0]} Workspace`;
    org = await Organization.create({
      name: orgName,
      slug: `${slugify(orgName)}-${generateRandomToken(3)}`,
    });
    await Subscription.create({ organizationId: org._id, plan: 'growth', status: 'active' });
    user = await User.create({
      organizationId: org._id,
      name: payload.name || email,
      email,
      googleId: payload.sub,
      avatarUrl: payload.picture,
      role: 'org_admin',
      emailVerified: Boolean(payload.email_verified),
    });
  } else {
    if (!user.googleId) {
      user.googleId = payload.sub;
      user.emailVerified = true;
      await user.save();
    }
    org = await Organization.findById(user.organizationId);
  }

  if (!user.isActive) {
    throw Errors.forbidden('Account is disabled');
  }

  const tokens = await issueAuthTokens(user);
  await logAudit({
    organizationId: user.organizationId.toString(),
    actorUserId: user._id.toString(),
    actorEmail: user.email,
    actorRole: user.role,
    action: 'google_login_success',
    resourceType: 'auth',
    ipAddress: params.ipAddress,
  });

  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId.toString(),
      organizationName: org?.name || '',
      emailVerified: user.emailVerified,
      permissions: ROLE_PERMISSIONS[user.role],
    },
    tokens,
  };
}

export async function refreshSession(refreshToken: string) {
  let decoded: JwtPayload;
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as JwtPayload;
  } catch {
    throw Errors.unauthorized('Invalid or expired refresh token');
  }

  if (decoded.type !== 'refresh') {
    throw Errors.unauthorized('Invalid token type');
  }

  const tokenHash = hashToken(refreshToken);
  const user = await User.findOne({
    _id: decoded.sub,
    refreshTokenHashes: tokenHash,
    isActive: true,
    deletedAt: { $exists: false },
  });

  if (!user) {
    throw Errors.unauthorized('Refresh token revoked or user not found');
  }

  await User.updateOne({ _id: user._id }, { $pull: { refreshTokenHashes: tokenHash } });
  return issueAuthTokens(user);
}

export async function logoutUser(userId: string, refreshToken?: string): Promise<void> {
  if (refreshToken) {
    await User.updateOne(
      { _id: userId },
      { $pull: { refreshTokenHashes: hashToken(refreshToken) } }
    );
  } else {
    await User.updateOne({ _id: userId }, { $set: { refreshTokenHashes: [] } });
  }
}

export async function verifyEmailToken(token: string): Promise<void> {
  const user = await User.findOne({
    emailVerificationTokenHash: hashToken(token),
    emailVerificationExpires: { $gt: new Date() },
  });
  if (!user) {
    throw Errors.badRequest('Verification token is invalid or expired');
  }
  user.emailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();
}

export async function requestPasswordReset(email: string): Promise<{ resetToken?: string }> {
  const user = await User.findOne({ email: email.trim().toLowerCase(), isActive: true });
  if (!user) {
    return {};
  }
  const resetToken = generateRandomToken(24);
  user.passwordResetTokenHash = hashToken(resetToken);
  user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
  await user.save();
  return { resetToken: env.SMTP_HOST ? undefined : resetToken };
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const user = await User.findOne({
    passwordResetTokenHash: hashToken(token),
    passwordResetExpires: { $gt: new Date() },
  });
  if (!user) {
    throw Errors.badRequest('Password reset token is invalid or expired');
  }
  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  user.refreshTokenHashes = [];
  await user.save();
}

export async function inviteOrgMember(params: {
  organizationId: string;
  actorUserId: string;
  name: string;
  email: string;
  role: UserRole;
  password: string;
}) {
  const email = params.email.trim().toLowerCase();
  const exists = await User.findOne({ email });
  if (exists) {
    throw Errors.conflict('A user with this email already exists');
  }
  if (params.role === 'super_admin') {
    throw Errors.forbidden('Cannot invite super_admin from organization workspace');
  }

  const passwordHash = await bcrypt.hash(params.password, 12);
  const user = await User.create({
    organizationId: params.organizationId,
    name: params.name.trim(),
    email,
    passwordHash,
    role: params.role,
    emailVerified: true,
  });

  await AuditLog.create({
    organizationId: params.organizationId,
    actorUserId: params.actorUserId,
    action: 'team_member_invited',
    resourceType: 'user',
    resourceId: user._id.toString(),
    details: { email, role: params.role },
  });

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
  };
}
