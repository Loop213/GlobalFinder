import mongoose, { Document, Schema } from 'mongoose';

export interface ISearchJob extends Document {
  organizationId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  productId?: mongoose.Types.ObjectId;
  filters: {
    productName?: string;
    country?: string;
    state?: string;
    city?: string;
    postalCode?: string;
    industry?: string;
    companySize?: string;
    buyerCategory?: string;
    keywords: string[];
    contactDesignation?: string;
    requireWebsite?: boolean;
    requireEmail?: boolean;
    requirePhone?: boolean;
    dataSources: string[];
    maxResults: number;
  };
  generatedKeywords: string[];
  status: 'queued' | 'running' | 'completed' | 'cancelled' | 'failed';
  progress: number;
  totalFound: number;
  importedCount: number;
  duplicateCount: number;
  apiCreditsUsed: number;
  estimatedCostUsd: number;
  errorMessage?: string;
  startedAt?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const searchJobSchema = new Schema<ISearchJob>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product' },
    filters: {
      productName: { type: String },
      country: { type: String },
      state: { type: String },
      city: { type: String },
      postalCode: { type: String },
      industry: { type: String },
      companySize: { type: String },
      buyerCategory: { type: String },
      keywords: [{ type: String }],
      contactDesignation: { type: String },
      requireWebsite: { type: Boolean, default: false },
      requireEmail: { type: Boolean, default: false },
      requirePhone: { type: Boolean, default: false },
      dataSources: [{ type: String }],
      maxResults: { type: Number, default: 25, min: 1, max: 200 },
    },
    generatedKeywords: [{ type: String }],
    status: {
      type: String,
      enum: ['queued', 'running', 'completed', 'cancelled', 'failed'],
      default: 'queued',
    },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    totalFound: { type: Number, default: 0 },
    importedCount: { type: Number, default: 0 },
    duplicateCount: { type: Number, default: 0 },
    apiCreditsUsed: { type: Number, default: 0 },
    estimatedCostUsd: { type: Number, default: 0 },
    errorMessage: { type: String },
    startedAt: { type: Date },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
  },
  { timestamps: true, collection: 'SearchJobs' }
);

searchJobSchema.index({ organizationId: 1, createdAt: -1 });
searchJobSchema.index({ organizationId: 1, status: 1 });

export const SearchJob = mongoose.model<ISearchJob>('SearchJob', searchJobSchema);
