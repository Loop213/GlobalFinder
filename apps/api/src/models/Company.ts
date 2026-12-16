import mongoose, { Document, Schema } from 'mongoose';

export interface ICompany extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  normalizedName: string;
  website?: string;
  normalizedDomain?: string;
  industry?: string;
  companySize?: string;
  country?: string;
  state?: string;
  city?: string;
  address?: string;
  postalCode?: string;
  description?: string;
  linkedinUrl?: string;
  providerExternalIds: { provider: string; externalId: string }[];
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const companySchema = new Schema<ICompany>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, lowercase: true, trim: true },
    website: { type: String, trim: true },
    normalizedDomain: { type: String, lowercase: true, trim: true },
    industry: { type: String, trim: true },
    companySize: { type: String, trim: true },
    country: { type: String, trim: true },
    state: { type: String, trim: true },
    city: { type: String, trim: true },
    address: { type: String, trim: true },
    postalCode: { type: String, trim: true },
    description: { type: String, trim: true },
    linkedinUrl: { type: String, trim: true },
    providerExternalIds: [
      {
        provider: { type: String, required: true },
        externalId: { type: String, required: true },
      },
    ],
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'Companies' }
);

companySchema.index({ organizationId: 1, normalizedDomain: 1 });
companySchema.index({ organizationId: 1, normalizedName: 1, country: 1, city: 1 });

export const Company = mongoose.model<ICompany>('Company', companySchema);
