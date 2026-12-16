import mongoose, { Document, Schema } from 'mongoose';
import { DEFAULT_SCORING_WEIGHTS, ScoringWeights } from '@gbf/shared';

export interface IOrganization extends Document {
  name: string;
  slug: string;
  industry?: string;
  website?: string;
  country?: string;
  address?: string;
  phone?: string;
  senderCompanyDetails?: {
    legalName?: string;
    senderName?: string;
    senderTitle?: string;
    physicalAddress?: string;
    optOutFooter?: string;
  };
  scoringWeights: ScoringWeights;
  complianceSettings: {
    gdprEnabled: boolean;
    canSpamFooterRequired: boolean;
    dataRetentionDays: number;
    requireCampaignApproval: boolean;
    dailySendLimit: number;
  };
  customCategories?: string[];
  customCountries?: string[];
  customIndustries?: string[];
  gmailIntegration?: {
    connected: boolean;
    email?: string;
    encryptedAccessToken?: string;
    encryptedRefreshToken?: string;
    tokenExpiry?: Date;
    scopes?: string[];
    connectedAt?: Date;
    connectedBy?: mongoose.Types.ObjectId;
  };
  isActive: boolean;
  demoModeEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const organizationSchema = new Schema<IOrganization>(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    industry: { type: String, trim: true },
    website: { type: String, trim: true },
    country: { type: String, trim: true },
    address: { type: String, trim: true },
    phone: { type: String, trim: true },
    senderCompanyDetails: {
      legalName: { type: String, trim: true },
      senderName: { type: String, trim: true },
      senderTitle: { type: String, trim: true },
      physicalAddress: { type: String, trim: true },
      optOutFooter: {
        type: String,
        default: 'If you prefer not to receive further emails from us, you may opt out anytime using the unsubscribe link below.',
      },
    },
    scoringWeights: {
      productRelevance: { type: Number, default: DEFAULT_SCORING_WEIGHTS.productRelevance },
      buyerCategoryMatch: { type: Number, default: DEFAULT_SCORING_WEIGHTS.buyerCategoryMatch },
      verifiedContact: { type: Number, default: DEFAULT_SCORING_WEIGHTS.verifiedContact },
      targetCountryMatch: { type: Number, default: DEFAULT_SCORING_WEIGHTS.targetCountryMatch },
      companyCredibility: { type: Number, default: DEFAULT_SCORING_WEIGHTS.companyCredibility },
      purchasingEvidence: { type: Number, default: DEFAULT_SCORING_WEIGHTS.purchasingEvidence },
    },
    complianceSettings: {
      gdprEnabled: { type: Boolean, default: true },
      canSpamFooterRequired: { type: Boolean, default: true },
      dataRetentionDays: { type: Number, default: 365 },
      requireCampaignApproval: { type: Boolean, default: true },
      dailySendLimit: { type: Number, default: 250 },
    },
    customCategories: [{ type: String, trim: true }],
    customCountries: [{ type: String, trim: true }],
    customIndustries: [{ type: String, trim: true }],
    gmailIntegration: {
      connected: { type: Boolean, default: false },
      email: { type: String, trim: true },
      encryptedAccessToken: { type: String, select: false },
      encryptedRefreshToken: { type: String, select: false },
      tokenExpiry: { type: Date },
      scopes: [{ type: String }],
      connectedAt: { type: Date },
      connectedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    },
    isActive: { type: Boolean, default: true },
    demoModeEnabled: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'Organizations' }
);

export const Organization = mongoose.model<IOrganization>('Organization', organizationSchema);
