import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Permission, ROLE_PERMISSIONS, UserRole } from '@gbf/shared';
import { env } from '../config/env';
import { AuditLog, Role, User } from '../models';
import { Errors } from '../utils/errors';

export interface AuthContext {
  userId: string;
  organizationId: string;
  role: UserRole;
  email: string;
  name: string;
  permissions: Permission[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export interface JwtPayload {
  sub: string;
  org: string;
  role: UserRole;
  email: string;
  type: 'access' | 'refresh';
}

export function signAccessToken(payload: Omit<JwtPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function signRefreshToken(payload: Omit<JwtPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'refresh' }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const cookieToken = req.cookies?.gbf_access as string | undefined;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : cookieToken;

    if (!token) {
      throw Errors.unauthorized('Missing authentication token');
    }

    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtPayload;
    if (decoded.type !== 'access') {
      throw Errors.unauthorized('Invalid token type');
    }

    const user = await User.findOne({
      _id: decoded.sub,
      isActive: true,
      deletedAt: { $exists: false },
    }).lean();

    if (!user) {
      throw Errors.unauthorized('Account inactive or not found');
    }

    let permissions: Permission[] = ROLE_PERMISSIONS[user.role] || [];
    if (user.roleId) {
      const customRole = await Role.findById(user.roleId).lean();
      if (customRole?.permissions?.length) {
        permissions = customRole.permissions;
      }
    }

    req.auth = {
      userId: user._id.toString(),
      organizationId: user.organizationId.toString(),
      role: user.role,
      email: user.email,
      name: user.name,
      permissions,
    };
    next();
  } catch (err) {
    if (err instanceof jwt.JsonWebTokenError || err instanceof jwt.TokenExpiredError) {
      next(Errors.unauthorized('Invalid or expired session token'));
      return;
    }
    next(err);
  }
}

export function requirePermission(...required: Permission[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.auth) {
      next(Errors.unauthorized());
      return;
    }

    if (req.auth.role === 'super_admin') {
      next();
      return;
    }

    const hasAll = required.every((perm) => req.auth!.permissions.includes(perm));
    if (!hasAll) {
      await AuditLog.create({
        organizationId: req.auth.organizationId,
        actorUserId: req.auth.userId,
        actorEmail: req.auth.email,
        actorRole: req.auth.role,
        action: 'access_denied',
        resourceType: 'permission',
        status: 'denied',
        ipAddress: req.ip,
        details: { required, path: req.originalUrl, method: req.method },
      }).catch(() => {});
      next(Errors.forbidden(`Missing required permission: ${required.join(', ')}`));
      return;
    }
    next();
  };
}

export function requireRole(...roles: UserRole[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.auth) {
      next(Errors.unauthorized());
      return;
    }
    if (!roles.includes(req.auth.role)) {
      next(Errors.forbidden('Role is not authorized for this resource'));
      return;
    }
    next();
  };
}
