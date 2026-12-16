import mongoose, { Document, Schema } from 'mongoose';

export interface ISearchResult extends Document {
  organizationId: mongoose.Types.ObjectId;
  searchJobId: mongoose.Types.ObjectId;
  provider: string;
  providerExternalId?: string;
  companyName: string;
  contactName?: string;
  designation?: string;
  email?: string;
  phone?: string;
  website?: string;
  country?: string;
  state?: string;
  city?: string;
  address?: string;
  postalCode?: string;
  industry?: string;
  buyerCategory?: string;
  description?: string;
  linkedinUrl?: string;
  sourceUrl?: string;
  relevanceEvidence: string[];
  isDuplicate: boolean;
  existingBuyerId?: mongoose.Types.ObjectId;
  importedBuyerId?: mongoose.Types.ObjectId;
  importedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const searchResultSchema = new Schema<ISearchResult>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    searchJobId: {
      type: Schema.Types.ObjectId,
      ref: 'SearchJob',
      required: true,
      index: true,
    },
    provider: { type: String, required: true },
    providerExternalId: { type: String },
    companyName: { type: String, required: true },
    contactName: { type: String },
    designation: { type: String },
    email: { type: String },
    phone: { type: String },
    website: { type: String },
    country: { type: String },
    state: { type: String },
    city: { type: String },
    address: { type: String },
    postalCode: { type: String },
    industry: { type: String },
    buyerCategory: { type: String },
    description: { type: String },
    linkedinUrl: { type: String },
    sourceUrl: { type: String },
    relevanceEvidence: [{ type: String }],
    isDuplicate: { type: Boolean, default: false },
    existingBuyerId: { type: Schema.Types.ObjectId, ref: 'Buyer' },
    importedBuyerId: { type: Schema.Types.ObjectId, ref: 'Buyer' },
    importedAt: { type: Date },
  },
  { timestamps: true, collection: 'SearchResults' }
);

searchResultSchema.index({ organizationId: 1, searchJobId: 1, createdAt: 1 });

export const SearchResult = mongoose.model<ISearchResult>('SearchResult', searchResultSchema);
