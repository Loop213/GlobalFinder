import mongoose, { Document, Schema } from 'mongoose';

export interface ISuppressionList extends Document {
  organizationId: mongoose.Types.ObjectId;
  email?: string;
  domain?: string;
  buyerId?: mongoose.Types.ObjectId;
  reason: 'unsubscribed' | 'hard_bounce' | 'invalid_email' | 'manual_opt_out' | 'complaint';
  notes?: string;
  addedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const suppressionListSchema = new Schema<ISuppressionList>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    email: { type: String, lowercase: true, trim: true },
    domain: { type: String, lowercase: true, trim: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer' },
    reason: {
      type: String,
      enum: ['unsubscribed', 'hard_bounce', 'invalid_email', 'manual_opt_out', 'complaint'],
      required: true,
    },
    notes: { type: String },
    addedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'SuppressionLists' }
);

suppressionListSchema.index(
  { organizationId: 1, email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } }
);
suppressionListSchema.index({ organizationId: 1, domain: 1 });

export const SuppressionList = mongoose.model<ISuppressionList>(
  'SuppressionList',
  suppressionListSchema
);
