import mongoose, { Document, Schema } from 'mongoose';
import {
  BUYER_CATEGORIES,
  BuyerCategory,
  EMAIL_VALIDATION_STATUSES,
  EmailValidationStatus,
  LEAD_PRIORITIES,
  LEAD_STATUSES,
  LeadPriority,
  LeadStatus,
} from '@gbf/shared';

export interface IBuyer extends Document {
  organizationId: mongoose.Types.ObjectId;
  companyId?: mongoose.Types.ObjectId;
  productId?: mongoose.Types.ObjectId;
  assignedTo?: mongoose.Types.ObjectId;
  createdBy?: mongoose.Types.ObjectId;
  buyerCode: string;

  companyName: string;
  normalizedCompanyName: string;
  contactName?: string;
  designation?: string;
  industry?: string;
  companySize?: string;
  buyerType: BuyerCategory;
  website?: string;
  normalizedDomain?: string;

  email?: string;
  normalizedEmail?: string;
  emailStatus: EmailValidationStatus;
  emailValidationReason?: string;
  emailValidationConfidence?: number;
  lastVerifiedAt?: Date;

  phone?: string;
  normalizedPhone?: string;
  phoneExtension?: string;
  phoneCountry?: string;
  phoneValid?: boolean;

  country?: string;
  state?: string;
  city?: string;
  address?: string;
  postalCode?: string;

  description?: string;
  relevantProducts: string[];
  linkedinUrl?: string;
  sourceUrl?: string;
  dataProvider: string;
  researchSource?: string;
  providerExternalId?: string;
  dateCollected: Date;
  relevanceEvidence: string[];

  aiClassification?: {
    buyerType: BuyerCategory;
    relevanceScore: number;
    productMatch: boolean;
    businessType: string;
    evidence: string[];
    confidenceScore: number;
    priority: LeadPriority;
    recommendedAction: string;
    classificationReason: string;
    needsReview: boolean;
    reviewedBy?: mongoose.Types.ObjectId;
    reviewedAt?: Date;
    classifiedAt?: Date;
  };

  leadScore: number;
  priority: LeadPriority;
  scoreBreakdown: {
    productRelevance: number;
    buyerCategoryMatch: number;
    verifiedContact: number;
    targetCountryMatch: number;
    companyCredibility: number;
    purchasingEvidence: number;
  };

  leadStatus: LeadStatus;
  tags: string[];
  notes: {
    _id?: mongoose.Types.ObjectId;
    authorId: mongoose.Types.ObjectId;
    authorName: string;
    content: string;
    createdAt: Date;
  }[];

  mergedIntoId?: mongoose.Types.ObjectId;
  isMerged: boolean;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const buyerSchema = new Schema<IBuyer>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', index: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    buyerCode: { type: String, required: true, trim: true },

    companyName: { type: String, required: true, trim: true, maxlength: 220 },
    normalizedCompanyName: { type: String, required: true, lowercase: true, trim: true },
    contactName: { type: String, trim: true },
    designation: { type: String, trim: true },
    industry: { type: String, trim: true },
    companySize: { type: String, trim: true },
    buyerType: { type: String, enum: BUYER_CATEGORIES, default: 'Unknown' },
    website: { type: String, trim: true },
    normalizedDomain: { type: String, lowercase: true, trim: true },

    email: { type: String, trim: true },
    normalizedEmail: { type: String, lowercase: true, trim: true },
    emailStatus: {
      type: String,
      enum: EMAIL_VALIDATION_STATUSES,
      default: 'Not verified',
    },
    emailValidationReason: { type: String },
    emailValidationConfidence: { type: Number, min: 0, max: 100 },
    lastVerifiedAt: { type: Date },

    phone: { type: String, trim: true },
    normalizedPhone: { type: String, trim: true },
    phoneExtension: { type: String, trim: true },
    phoneCountry: { type: String, trim: true },
    phoneValid: { type: Boolean },

    country: { type: String, trim: true },
    state: { type: String, trim: true },
    city: { type: String, trim: true },
    address: { type: String, trim: true },
    postalCode: { type: String, trim: true },

    description: { type: String, trim: true },
    relevantProducts: [{ type: String, trim: true }],
    linkedinUrl: { type: String, trim: true },
    sourceUrl: { type: String, trim: true },
    dataProvider: { type: String, default: 'manual' },
    researchSource: { type: String, trim: true },
    providerExternalId: { type: String, trim: true },
    dateCollected: { type: Date, default: Date.now },
    relevanceEvidence: [{ type: String }],

    aiClassification: {
      buyerType: { type: String, enum: BUYER_CATEGORIES },
      relevanceScore: { type: Number, min: 0, max: 100 },
      productMatch: { type: Boolean },
      businessType: { type: String },
      evidence: [{ type: String }],
      confidenceScore: { type: Number, min: 0, max: 100 },
      priority: { type: String, enum: LEAD_PRIORITIES },
      recommendedAction: { type: String },
      classificationReason: { type: String },
      needsReview: { type: Boolean, default: false },
      reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      reviewedAt: { type: Date },
      classifiedAt: { type: Date },
    },

    leadScore: { type: Number, default: 0, min: 0, max: 100 },
    priority: { type: String, enum: LEAD_PRIORITIES, default: 'Low-priority lead' },
    scoreBreakdown: {
      productRelevance: { type: Number, default: 0 },
      buyerCategoryMatch: { type: Number, default: 0 },
      verifiedContact: { type: Number, default: 0 },
      targetCountryMatch: { type: Number, default: 0 },
      companyCredibility: { type: Number, default: 0 },
      purchasingEvidence: { type: Number, default: 0 },
    },

    leadStatus: { type: String, enum: LEAD_STATUSES, default: 'New' },
    tags: [{ type: String, trim: true }],
    notes: [
      {
        authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        authorName: { type: String, required: true },
        content: { type: String, required: true, maxlength: 4000 },
        createdAt: { type: Date, default: Date.now },
      },
    ],

    mergedIntoId: { type: Schema.Types.ObjectId, ref: 'Buyer' },
    isMerged: { type: Boolean, default: false },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'Buyers' }
);

buyerSchema.index({ organizationId: 1, buyerCode: 1 }, { unique: true });
buyerSchema.index({ organizationId: 1, normalizedEmail: 1 });
buyerSchema.index({ organizationId: 1, normalizedDomain: 1 });
buyerSchema.index({ organizationId: 1, normalizedPhone: 1 });
buyerSchema.index({ organizationId: 1, normalizedCompanyName: 1, country: 1, city: 1 });
buyerSchema.index({ organizationId: 1, leadStatus: 1, priority: 1 });
buyerSchema.index({ organizationId: 1, country: 1, buyerType: 1, emailStatus: 1 });
buyerSchema.index({ organizationId: 1, isMerged: 1, createdAt: -1 });

export const Buyer = mongoose.model<IBuyer>('Buyer', buyerSchema);
