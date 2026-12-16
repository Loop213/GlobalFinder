import mongoose, { Document, Schema } from 'mongoose';

export interface ICampaign extends Document {
  organizationId: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  approvedBy?: mongoose.Types.ObjectId;
  approvedAt?: Date;
  name: string;
  productId: mongoose.Types.ObjectId;
  templateId?: mongoose.Types.ObjectId;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  attachmentIds: mongoose.Types.ObjectId[];
  catalogueLink?: string;
  status: 'draft' | 'approved' | 'scheduled' | 'running' | 'paused' | 'completed' | 'cancelled';
  sendingLimits: {
    dailyLimit: number;
    delayBetweenEmailsSec: number;
    respectRecipientTimezone: boolean;
    sendWindowStartHour: number;
    sendWindowEndHour: number;
  };
  followUpConfig: {
    enabled: boolean;
    delayDays: number;
    subject?: string;
    bodyText?: string;
  };
  scheduledFor?: Date;
  startedAt?: Date;
  pausedAt?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  metrics: {
    totalRecipients: number;
    queued: number;
    sent: number;
    failed: number;
    bounced: number;
    replied: number;
    unsubscribed: number;
  };
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const campaignSchema = new Schema<ICampaign>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    name: { type: String, required: true, trim: true, maxlength: 180 },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    templateId: { type: Schema.Types.ObjectId, ref: 'EmailTemplate' },
    subject: { type: String, required: true, trim: true, maxlength: 240 },
    bodyHtml: { type: String, required: true },
    bodyText: { type: String, required: true },
    attachmentIds: [{ type: Schema.Types.ObjectId, ref: 'Attachment' }],
    catalogueLink: { type: String, trim: true },
    status: {
      type: String,
      enum: ['draft', 'approved', 'scheduled', 'running', 'paused', 'completed', 'cancelled'],
      default: 'draft',
    },
    sendingLimits: {
      dailyLimit: { type: Number, default: 100, min: 1, max: 500 },
      delayBetweenEmailsSec: { type: Number, default: 30, min: 1, max: 3600 },
      respectRecipientTimezone: { type: Boolean, default: true },
      sendWindowStartHour: { type: Number, default: 8, min: 0, max: 23 },
      sendWindowEndHour: { type: Number, default: 18, min: 1, max: 23 },
    },
    followUpConfig: {
      enabled: { type: Boolean, default: false },
      delayDays: { type: Number, default: 4, min: 1, max: 30 },
      subject: { type: String },
      bodyText: { type: String },
    },
    scheduledFor: { type: Date },
    startedAt: { type: Date },
    pausedAt: { type: Date },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    metrics: {
      totalRecipients: { type: Number, default: 0 },
      queued: { type: Number, default: 0 },
      sent: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      bounced: { type: Number, default: 0 },
      replied: { type: Number, default: 0 },
      unsubscribed: { type: Number, default: 0 },
    },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'Campaigns' }
);

campaignSchema.index({ organizationId: 1, status: 1, createdAt: -1 });

export const Campaign = mongoose.model<ICampaign>('Campaign', campaignSchema);
