import mongoose, { Document, Schema } from 'mongoose';

export interface IApiProvider extends Document {
  organizationId: mongoose.Types.ObjectId;
  providerKey:
    | 'google_places'
    | 'google_cse'
    | 'apollo'
    | 'hunter'
    | 'zerobounce'
    | 'gemini'
    | 'custom_directory';
  displayName: string;
  isEnabled: boolean;
  encryptedApiKey?: string;
  encryptedSecondarySecret?: string;
  keyPreview?: string;
  rateLimitPerMinute: number;
  monthlyCreditLimit: number;
  monthlyCreditsUsed: number;
  costPerCreditUsd: number;
  lastUsedAt?: Date;
  lastError?: string;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const apiProviderSchema = new Schema<IApiProvider>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    providerKey: {
      type: String,
      enum: [
        'google_places',
        'google_cse',
        'apollo',
        'hunter',
        'zerobounce',
        'gemini',
        'custom_directory',
      ],
      required: true,
    },
    displayName: { type: String, required: true },
    isEnabled: { type: Boolean, default: false },
    encryptedApiKey: { type: String, select: false },
    encryptedSecondarySecret: { type: String, select: false },
    keyPreview: { type: String },
    rateLimitPerMinute: { type: Number, default: 30, min: 1 },
    monthlyCreditLimit: { type: Number, default: 1000, min: 0 },
    monthlyCreditsUsed: { type: Number, default: 0, min: 0 },
    costPerCreditUsd: { type: Number, default: 0.01, min: 0 },
    lastUsedAt: { type: Date },
    lastError: { type: String },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'ApiProviders' }
);

apiProviderSchema.index({ organizationId: 1, providerKey: 1 }, { unique: true });

export const ApiProvider = mongoose.model<IApiProvider>('ApiProvider', apiProviderSchema);
