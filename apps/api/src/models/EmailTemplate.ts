import mongoose, { Document, Schema } from 'mongoose';
import { EMAIL_TEMPLATE_TYPES, EmailTemplateType } from '@gbf/shared';

export interface IEmailTemplate extends Document {
  organizationId: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  name: string;
  templateType: EmailTemplateType;
  language: string;
  tone: 'professional' | 'consultative' | 'concise' | 'warm';
  length: 'short' | 'medium' | 'detailed';
  subject: string;
  bodyHtml: string;
  bodyText: string;
  variables: string[];
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const emailTemplateSchema = new Schema<IEmailTemplate>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    templateType: { type: String, enum: EMAIL_TEMPLATE_TYPES, required: true },
    language: { type: String, default: 'English' },
    tone: {
      type: String,
      enum: ['professional', 'consultative', 'concise', 'warm'],
      default: 'professional',
    },
    length: { type: String, enum: ['short', 'medium', 'detailed'], default: 'medium' },
    subject: { type: String, required: true, trim: true, maxlength: 240 },
    bodyHtml: { type: String, required: true },
    bodyText: { type: String, required: true },
    variables: [{ type: String }],
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'EmailTemplates' }
);

emailTemplateSchema.index({ organizationId: 1, templateType: 1 });

export const EmailTemplate = mongoose.model<IEmailTemplate>('EmailTemplate', emailTemplateSchema);
