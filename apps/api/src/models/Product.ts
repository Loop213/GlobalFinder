import mongoose, { Document, Schema } from 'mongoose';

export interface IProduct extends Document {
  organizationId: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  name: string;
  offeringType: 'product' | 'service';
  category: string;
  subcategory?: string;
  description: string;
  images: string[];
  cataloguePdfId?: mongoose.Types.ObjectId;
  cataloguePdfUrl?: string;
  companyDetails?: string;
  priceRange?: string;
  minimumOrderQuantity?: number;
  manufacturingCountry?: string;
  targetCountries: string[];
  keywords: string[];
  targetBuyerCategories: string[];
  hsCode?: string;
  uniqueSellingPoints: string[];
  businessWebsite?: string;
  isActive: boolean;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    offeringType: { type: String, enum: ['product', 'service'], default: 'product' },
    category: { type: String, required: true, trim: true },
    subcategory: { type: String, trim: true },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    images: [{ type: String, trim: true }],
    cataloguePdfId: { type: Schema.Types.ObjectId, ref: 'Attachment' },
    cataloguePdfUrl: { type: String, trim: true },
    companyDetails: { type: String, trim: true },
    priceRange: { type: String, trim: true },
    minimumOrderQuantity: { type: Number, min: 0 },
    manufacturingCountry: { type: String, trim: true },
    targetCountries: [{ type: String, trim: true }],
    keywords: [{ type: String, trim: true }],
    targetBuyerCategories: [{ type: String, trim: true }],
    hsCode: { type: String, trim: true },
    uniqueSellingPoints: [{ type: String, trim: true }],
    businessWebsite: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'Products' }
);

productSchema.index({ organizationId: 1, name: 1 });
productSchema.index({ organizationId: 1, category: 1 });

export const Product = mongoose.model<IProduct>('Product', productSchema);
