import mongoose, { Document, Schema } from 'mongoose';

export interface IBuyerSource extends Document {
  organizationId: mongoose.Types.ObjectId;
  buyerId: mongoose.Types.ObjectId;
  dataProvider: string;
  researchSource?: string;
  sourceUrl?: string;
  providerExternalId?: string;
  rawPayloadSummary?: Record<string, unknown>;
  collectedBy?: mongoose.Types.ObjectId;
  collectedAt: Date;
  lastVerifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const buyerSourceSchema = new Schema<IBuyerSource>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', required: true, index: true },
    dataProvider: { type: String, required: true, trim: true },
    researchSource: { type: String, trim: true },
    sourceUrl: { type: String, trim: true },
    providerExternalId: { type: String, trim: true },
    rawPayloadSummary: { type: Schema.Types.Mixed },
    collectedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    collectedAt: { type: Date, default: Date.now },
    lastVerifiedAt: { type: Date },
  },
  { timestamps: true, collection: 'BuyerSources' }
);

buyerSourceSchema.index({ organizationId: 1, buyerId: 1, collectedAt: -1 });

export const BuyerSource = mongoose.model<IBuyerSource>('BuyerSource', buyerSourceSchema);
