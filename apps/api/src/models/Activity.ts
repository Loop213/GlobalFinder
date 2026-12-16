import mongoose, { Document, Schema } from 'mongoose';

export interface IActivity extends Document {
  organizationId: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId;
  userName?: string;
  buyerId?: mongoose.Types.ObjectId;
  campaignId?: mongoose.Types.ObjectId;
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
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const activitySchema = new Schema<IActivity>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    userName: { type: String },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', index: true },
    campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign' },
    type: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String },
    metadata: { type: Schema.Types.Mixed },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'Activities' }
);

activitySchema.index({ organizationId: 1, createdAt: -1 });

export const Activity = mongoose.model<IActivity>('Activity', activitySchema);
