import mongoose, { Document, Schema } from 'mongoose';

export interface ICampaignRecipient extends Document {
  organizationId: mongoose.Types.ObjectId;
  campaignId: mongoose.Types.ObjectId;
  buyerId: mongoose.Types.ObjectId;
  email: string;
  normalizedEmail: string;
  step: number;
  idempotencyKey: string;
  personalizedSubject: string;
  personalizedBodyHtml: string;
  personalizedBodyText: string;
  status:
    | 'pending'
    | 'queued'
    | 'sent'
    | 'failed'
    | 'bounced'
    | 'replied'
    | 'unsubscribed'
    | 'suppressed'
    | 'cancelled';
  providerMessageId?: string;
  threadId?: string;
  scheduledAt?: Date;
  sentAt?: Date;
  repliedAt?: Date;
  bouncedAt?: Date;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const campaignRecipientSchema = new Schema<ICampaignRecipient>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true, index: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', required: true, index: true },
    email: { type: String, required: true, trim: true },
    normalizedEmail: { type: String, required: true, lowercase: true, trim: true },
    step: { type: Number, default: 1, min: 1 },
    idempotencyKey: { type: String, required: true, unique: true },
    personalizedSubject: { type: String, required: true },
    personalizedBodyHtml: { type: String, required: true },
    personalizedBodyText: { type: String, required: true },
    status: {
      type: String,
      enum: [
        'pending',
        'queued',
        'sent',
        'failed',
        'bounced',
        'replied',
        'unsubscribed',
        'suppressed',
        'cancelled',
      ],
      default: 'pending',
    },
    providerMessageId: { type: String },
    threadId: { type: String },
    scheduledAt: { type: Date },
    sentAt: { type: Date },
    repliedAt: { type: Date },
    bouncedAt: { type: Date },
    errorMessage: { type: String },
  },
  { timestamps: true, collection: 'CampaignRecipients' }
);

campaignRecipientSchema.index({ organizationId: 1, campaignId: 1, buyerId: 1, step: 1 }, { unique: true });
campaignRecipientSchema.index({ organizationId: 1, campaignId: 1, status: 1 });

export const CampaignRecipient = mongoose.model<ICampaignRecipient>(
  'CampaignRecipient',
  campaignRecipientSchema
);
