import mongoose, { Document, Schema } from 'mongoose';

export interface ISubscription extends Document {
  organizationId: mongoose.Types.ObjectId;
  plan: 'starter' | 'growth' | 'enterprise';
  status: 'active' | 'trialing' | 'past_due' | 'cancelled';
  quotas: {
    maxBuyers: number;
    maxMonthlyAiCalls: number;
    maxMonthlyEmails: number;
    maxTeamMembers: number;
    maxApiDiscoveryCredits: number;
  };
  features: {
    apiDiscovery: boolean;
    aiClassification: boolean;
    gmailCampaigns: boolean;
    bulkVerification: boolean;
    advancedExports: boolean;
  };
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionSchema = new Schema<ISubscription>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      unique: true,
    },
    plan: { type: String, enum: ['starter', 'growth', 'enterprise'], default: 'growth' },
    status: {
      type: String,
      enum: ['active', 'trialing', 'past_due', 'cancelled'],
      default: 'active',
    },
    quotas: {
      maxBuyers: { type: Number, default: 25000 },
      maxMonthlyAiCalls: { type: Number, default: 5000 },
      maxMonthlyEmails: { type: Number, default: 10000 },
      maxTeamMembers: { type: Number, default: 25 },
      maxApiDiscoveryCredits: { type: Number, default: 5000 },
    },
    features: {
      apiDiscovery: { type: Boolean, default: true },
      aiClassification: { type: Boolean, default: true },
      gmailCampaigns: { type: Boolean, default: true },
      bulkVerification: { type: Boolean, default: true },
      advancedExports: { type: Boolean, default: true },
    },
    currentPeriodStart: { type: Date, default: Date.now },
    currentPeriodEnd: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true, collection: 'Subscriptions' }
);

export const Subscription = mongoose.model<ISubscription>('Subscription', subscriptionSchema);
