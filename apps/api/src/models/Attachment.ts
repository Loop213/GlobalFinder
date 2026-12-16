import mongoose, { Document, Schema } from 'mongoose';

export interface IAttachment extends Document {
  organizationId: mongoose.Types.ObjectId;
  uploadedBy: mongoose.Types.ObjectId;
  productId?: mongoose.Types.ObjectId;
  category:
    | 'product_catalogue'
    | 'company_profile'
    | 'product_photo'
    | 'pricing_sheet'
    | 'brochure'
    | 'recruitment_deck'
    | 'other';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageDriver: 'local' | 's3' | 'cloudinary';
  storageKey: string;
  publicUrl?: string;
  sha256: string;
  scanStatus: 'pending' | 'clean' | 'blocked';
  scanDetails?: string;
  createdAt: Date;
  updatedAt: Date;
}

const attachmentSchema = new Schema<IAttachment>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product' },
    category: {
      type: String,
      enum: [
        'product_catalogue',
        'company_profile',
        'product_photo',
        'pricing_sheet',
        'brochure',
        'recruitment_deck',
        'other',
      ],
      default: 'product_catalogue',
    },
    originalName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    storageDriver: { type: String, enum: ['local', 's3', 'cloudinary'], default: 'local' },
    storageKey: { type: String, required: true },
    publicUrl: { type: String },
    sha256: { type: String, required: true },
    scanStatus: { type: String, enum: ['pending', 'clean', 'blocked'], default: 'clean' },
    scanDetails: { type: String },
  },
  { timestamps: true, collection: 'Attachments' }
);

attachmentSchema.index({ organizationId: 1, category: 1, createdAt: -1 });

export const Attachment = mongoose.model<IAttachment>('Attachment', attachmentSchema);
