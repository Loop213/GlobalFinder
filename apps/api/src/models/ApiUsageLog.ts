import mongoose, { Document, Schema } from 'mongoose';

export interface IApiUsageLog extends Document {
  organizationId: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId;
  providerKey: string;
  operation: string;
  creditsUsed: number;
  estimatedCostUsd: number;
  latencyMs: number;
  status: 'success' | 'error' | 'rate_limited' | 'cached';
  errorMessage?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const apiUsageLogSchema = new Schema<IApiUsageLog>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    providerKey: { type: String, required: true, index: true },
    operation: { type: String, required: true },
    creditsUsed: { type: Number, default: 1 },
    estimatedCostUsd: { type: Number, default: 0 },
    latencyMs: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['success', 'error', 'rate_limited', 'cached'],
      default: 'success',
    },
    errorMessage: { type: String },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true, collection: 'ApiUsageLogs' }
);

apiUsageLogSchema.index({ organizationId: 1, createdAt: -1 });

export const ApiUsageLog = mongoose.model<IApiUsageLog>('ApiUsageLog', apiUsageLogSchema);
