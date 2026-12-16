import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth';
import { uploadAttachment } from '../middleware/upload';
import { Attachment, IAttachment } from '../models';
import {
  deleteAttachmentStorage,
  readAttachmentBuffer,
  saveUploadedAttachment,
} from '../services/storageService';
import { Errors } from '../utils/errors';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(requireAuth);

router.get('/', requirePermission('files:read'), async (req, res, next) => {
  try {
    const files = await Attachment.find({ organizationId: req.auth!.organizationId })
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, files);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requirePermission('files:write'),
  uploadAttachment.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) throw Errors.badRequest('No file uploaded');
      const category = (req.body?.category || 'product_catalogue') as IAttachment['category'];
      const productId = typeof req.body?.productId === 'string' ? req.body.productId : undefined;
      const saved = await saveUploadedAttachment({
        organizationId: req.auth!.organizationId,
        userId: req.auth!.userId,
        file: req.file,
        category,
        productId,
      });
      sendSuccess(res, saved, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id/download', requirePermission('files:read'), async (req, res, next) => {
  try {
    const file = await Attachment.findOne({
      _id: req.params.id,
      organizationId: req.auth!.organizationId,
    });
    if (!file) throw Errors.notFound('File not found');

    const buffer = await readAttachmentBuffer(file);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${file.originalName}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('files:delete'), async (req, res, next) => {
  try {
    const file = await Attachment.findOne({
      _id: req.params.id,
      organizationId: req.auth!.organizationId,
    });
    if (!file) throw Errors.notFound('File not found');

    await deleteAttachmentStorage(file);
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
