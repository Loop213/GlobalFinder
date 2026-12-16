import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Product } from '../models';
import { Errors } from '../utils/errors';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(requireAuth);

const productSchema = z.object({
  name: z.string().min(2).max(160),
  offeringType: z.enum(['product', 'service']).default('product'),
  category: z.string().min(2).max(100),
  subcategory: z.string().max(100).optional(),
  description: z.string().min(5).max(4000),
  images: z.array(z.string()).optional().default([]),
  cataloguePdfId: z.string().optional(),
  cataloguePdfUrl: z.string().optional(),
  companyDetails: z.string().max(2000).optional(),
  priceRange: z.string().max(120).optional(),
  minimumOrderQuantity: z.coerce.number().min(0).optional(),
  manufacturingCountry: z.string().max(100).optional(),
  targetCountries: z.array(z.string()).optional().default([]),
  keywords: z.array(z.string()).optional().default([]),
  targetBuyerCategories: z.array(z.string()).optional().default([]),
  hsCode: z.string().max(40).optional(),
  uniqueSellingPoints: z.array(z.string()).optional().default([]),
  businessWebsite: z.string().max(300).optional(),
});

router.get('/', requirePermission('products:read'), async (req, res, next) => {
  try {
    const products = await Product.find({
      organizationId: req.auth!.organizationId,
    })
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, products);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requirePermission('products:write'),
  validateBody(productSchema),
  async (req, res, next) => {
    try {
      const product = await Product.create({
        ...req.body,
        organizationId: req.auth!.organizationId,
        createdBy: req.auth!.userId,
      });
      sendSuccess(res, product, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id', requirePermission('products:read'), async (req, res, next) => {
  try {
    const product = await Product.findOne({
      _id: req.params.id,
      organizationId: req.auth!.organizationId,
    }).lean();
    if (!product) throw Errors.notFound('Product not found');
    sendSuccess(res, product);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id',
  requirePermission('products:write'),
  validateBody(productSchema.partial()),
  async (req, res, next) => {
    try {
      const updated = await Product.findOneAndUpdate(
        { _id: req.params.id, organizationId: req.auth!.organizationId },
        { $set: req.body },
        { new: true }
      );
      if (!updated) throw Errors.notFound('Product not found');
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:id', requirePermission('products:delete'), async (req, res, next) => {
  try {
    const deleted = await Product.findOneAndDelete({
      _id: req.params.id,
      organizationId: req.auth!.organizationId,
    });
    if (!deleted) throw Errors.notFound('Product not found');
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
