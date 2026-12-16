import { Router } from 'express';
import { verifyUnsubscribeToken } from '../config/crypto';
import { Buyer, CampaignRecipient, SuppressionList } from '../models';
import { Errors } from '../utils/errors';

const router = Router();

router.get('/unsubscribe', async (req, res, next) => {
  try {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const verified = verifyUnsubscribeToken(token);
    if (!verified) {
      throw Errors.badRequest('Invalid or expired unsubscribe link');
    }

    await SuppressionList.updateOne(
      { organizationId: verified.organizationId, email: verified.email },
      {
        $setOnInsert: {
          organizationId: verified.organizationId,
          email: verified.email,
          buyerId: verified.buyerId,
          reason: 'unsubscribed',
          notes: 'Recipient clicked one-click unsubscribe link',
        },
      },
      { upsert: true }
    );

    await Buyer.updateOne(
      { _id: verified.buyerId, organizationId: verified.organizationId },
      { $set: { leadStatus: 'Unsubscribed' } }
    );

    await CampaignRecipient.updateMany(
      {
        organizationId: verified.organizationId,
        buyerId: verified.buyerId,
        status: { $in: ['pending', 'queued'] },
      },
      { $set: { status: 'unsubscribed' } }
    );

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Unsubscribed</title></head>
<body style="font-family:system-ui,sans-serif;max-width:520px;margin:4rem auto;padding:1.5rem;border:1px solid #e5e7eb;border-radius:12px;">
  <h1 style="font-size:1.25rem;margin-bottom:0.5rem;">You have been unsubscribed</h1>
  <p style="color:#4b5563;">${verified.email} has been added to the suppression list and will not receive further outreach emails.</p>
</body>
</html>`);
  } catch (err) {
    next(err);
  }
});

export default router;
