import mongoose, { Document, Schema } from 'mongoose';

export interface IEmailHistory extends Document {
  organizationId: mongoose.Types.ObjectId;
  buyerId: mongoose.Types.ObjectId;
  campaignId?: mongoose.Types.ObjectId;
  recipientRecordId?: mongoose.Types.ObjectId;
  senderUserId?: mongoose.Types.ObjectId;
  senderEmail: string;
  recipientEmail: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  attachmentIds: mongoose.Types.ObjectId[];
  attachmentNames: string[];
  provider: 'gmail' | 'draft' | 'system';
  providerMessageId?: string;
  threadId?: string;
  status: 'draft' | 'queued' | 'sent' | 'failed' | 'bounced' | 'replied';
  replySnippet?: string;
  bounceReason?: string;
  followUpNumber: number;
  sentAt?: Date;
  repliedAt?: Date;
  bouncedAt?: Date;
  errorMessage?: string;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const emailHistorySchema = new Schema<IEmailHistory>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', required: true, index: true },
    campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', index: true },
    recipientRecordId: { type: Schema.Types.ObjectId, ref: 'CampaignRecipient' },
    senderUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    senderEmail: { type: String, required: true, trim: true },
    recipientEmail: { type: String, required: true, lowercase: true, trim: true },
    subject: { type: String, required: true },
    bodyHtml: { type: String, required: true },
    bodyText: { type: String, required: true },
    attachmentIds: [{ type: Schema.Types.ObjectId, ref: 'Attachment' }],
    attachmentNames: [{ type: String }],
    provider: { type: String, enum: ['gmail', 'draft', 'system'], default: 'gmail' },
    providerMessageId: { type: String, index: true },
    threadId: { type: String, index: true },
    status: {
      type: String,
      enum: ['draft', 'queued', 'sent', 'failed', 'bounced', 'replied'],
      default: 'queued',
    },
    replySnippet: { type: String },
    bounceReason: { type: String },
    followUpNumber: { type: Number, default: 0 },
    sentAt: { type: Date },
    repliedAt: { type: Date },
    bouncedAt: { type: Date },
    errorMessage: { type: String },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'EmailHistory' }
);

emailHistorySchema.index({ organizationId: 1, buyerId: 1, createdAt: -1 });
emailHistorySchema.index({ organizationId: 1, status: 1, createdAt: -1 });

export const EmailHistory = mongoose.model<IEmailHistory>('EmailHistory', emailHistorySchema);
