import mongoose from 'mongoose';
import { Activity, AuditLog, Notification } from '../models';

export async function logAudit(params: {
  organizationId?: string;
  actorUserId?: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  ipAddress?: string;
  userAgent?: string;
  status?: 'success' | 'failure' | 'denied';
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await AuditLog.create({
      organizationId: params.organizationId
        ? new mongoose.Types.ObjectId(params.organizationId)
        : undefined,
      actorUserId: params.actorUserId
        ? new mongoose.Types.ObjectId(params.actorUserId)
        : undefined,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      status: params.status || 'success',
      details: params.details,
    });
  } catch {
    // Audit logging should not crash primary request flows
  }
}

export async function logActivity(params: {
  organizationId: string;
  userId?: string;
  userName?: string;
  buyerId?: string;
  campaignId?: string;
  type:
    | 'buyer_created'
    | 'buyer_imported'
    | 'buyer_updated'
    | 'buyer_merged'
    | 'email_validated'
    | 'ai_classified'
    | 'search_completed'
    | 'campaign_started'
    | 'email_sent'
    | 'email_replied'
    | 'email_bounced'
    | 'note_added'
    | 'status_changed';
  title: string;
  description?: string;
  metadata?: Record<string, unknown>;
  isDemo?: boolean;
}): Promise<void> {
  try {
    await Activity.create({
      organizationId: new mongoose.Types.ObjectId(params.organizationId),
      userId: params.userId ? new mongoose.Types.ObjectId(params.userId) : undefined,
      userName: params.userName,
      buyerId: params.buyerId ? new mongoose.Types.ObjectId(params.buyerId) : undefined,
      campaignId: params.campaignId ? new mongoose.Types.ObjectId(params.campaignId) : undefined,
      type: params.type,
      title: params.title,
      description: params.description,
      metadata: params.metadata,
      isDemo: params.isDemo || false,
    });
  } catch {
    // Non-blocking activity log
  }
}

export async function createNotification(params: {
  organizationId: string;
  userId: string;
  type?: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  link?: string;
}): Promise<void> {
  try {
    await Notification.create({
      organizationId: new mongoose.Types.ObjectId(params.organizationId),
      userId: new mongoose.Types.ObjectId(params.userId),
      type: params.type || 'info',
      title: params.title,
      message: params.message,
      link: params.link,
    });
  } catch {
    // Non-blocking notification
  }
}
