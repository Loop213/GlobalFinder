import mongoose, { Document, Schema } from 'mongoose';
import { EMAIL_VALIDATION_STATUSES, EmailValidationStatus } from '@gbf/shared';

export interface IEmailValidation extends Document {
  organizationId: mongoose.Types.ObjectId;
  buyerId?: mongoose.Types.ObjectId;
  email: string;
  normalizedEmail: string;
  status: EmailValidationStatus;
  method: string;
  reason: string;
  confidence: number;
  checks: {
    syntaxValid: boolean;
    domainValid: boolean;
    hasMxRecords: boolean;
    mxHosts: string[];
    isDisposable: boolean;
    isRoleBased: boolean;
    isDuplicate: boolean;
    externalApiChecked: boolean;
    externalApiStatus?: string;
  };
  verifiedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const emailValidationSchema = new Schema<IEmailValidation>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', index: true },
    email: { type: String, required: true, trim: true },
    normalizedEmail: { type: String, required: true, lowercase: true, trim: true },
    status: { type: String, enum: EMAIL_VALIDATION_STATUSES, required: true },
    method: { type: String, required: true },
    reason: { type: String, required: true },
    confidence: { type: Number, required: true, min: 0, max: 100 },
    checks: {
      syntaxValid: { type: Boolean, required: true },
      domainValid: { type: Boolean, required: true },
      hasMxRecords: { type: Boolean, required: true },
      mxHosts: [{ type: String }],
      isDisposable: { type: Boolean, required: true },
      isRoleBased: { type: Boolean, required: true },
      isDuplicate: { type: Boolean, required: true },
      externalApiChecked: { type: Boolean, default: false },
      externalApiStatus: { type: String },
    },
    verifiedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'EmailValidations' }
);

emailValidationSchema.index({ organizationId: 1, normalizedEmail: 1, verifiedAt: -1 });

export const EmailValidation = mongoose.model<IEmailValidation>(
  'EmailValidation',
  emailValidationSchema
);
