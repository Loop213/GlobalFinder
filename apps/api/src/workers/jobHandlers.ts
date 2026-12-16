import {
  Buyer,
  Campaign,
  CampaignRecipient,
  SearchJob,
  SearchResult,
  SuppressionList,
} from '../models';
import {
  DiscoveredBuyerCandidate,
  executeProviderSearch,
  getProviderAdapter,
} from '../providers/providerRegistry';
import { createNotification, logActivity } from '../services/auditService';
import { findDuplicateBuyers } from '../services/dedupService';
import { validateEmailAddress } from '../services/emailValidationService';
import { sendOrDraftBuyerEmail } from '../services/gmailService';
import { enqueueJob, registerQueueHandler } from '../services/queueService';

export interface SearchJobPayload {
  searchJobId: string;
  organizationId: string;
  userId: string;
}

export interface BulkVerifyPayload {
  organizationId: string;
  userId: string;
  buyerIds: string[];
  skipDnsLookup?: boolean;
}

export interface CampaignSendPayload {
  organizationId: string;
  campaignId: string;
  recipientRecordId: string;
  userId: string;
  userName: string;
}

export function registerAllQueueHandlers(): void {
  registerQueueHandler<SearchJobPayload>('search-jobs', async (payload) => {
    const job = await SearchJob.findOne({
      _id: payload.searchJobId,
      organizationId: payload.organizationId,
    });
    if (!job || job.status === 'cancelled') return;

    job.status = 'running';
    job.startedAt = new Date();
    job.progress = 10;
    await job.save();

    const sources = job.filters.dataSources?.length
      ? job.filters.dataSources
      : ['google_places'];
    const allCandidates: DiscoveredBuyerCandidate[] = [];
    const providerNotes: string[] = [];
    let creditsUsed = 0;
    let estimatedCostUsd = 0;

    for (let idx = 0; idx < sources.length; idx++) {
      const freshJob = await SearchJob.findById(job._id).lean();
      if (freshJob?.status === 'cancelled') return;

      const sourceKey = sources[idx];
      const adapter = getProviderAdapter(sourceKey);
      if (!adapter) {
        providerNotes.push(`Unsupported provider: ${sourceKey}`);
        continue;
      }

      const res = await executeProviderSearch({
        provider: adapter,
        organizationId: payload.organizationId,
        userId: payload.userId,
        query: {
          keywords: job.filters.keywords?.length
            ? job.filters.keywords
            : job.generatedKeywords || [],
          productName: job.filters.productName,
          country: job.filters.country,
          state: job.filters.state,
          city: job.filters.city,
          postalCode: job.filters.postalCode,
          industry: job.filters.industry,
          companySize: job.filters.companySize,
          buyerCategory: job.filters.buyerCategory,
          contactDesignation: job.filters.contactDesignation,
          maxResults: job.filters.maxResults || 25,
        },
      });

      creditsUsed += res.creditsUsed;
      estimatedCostUsd += res.estimatedCostUsd;
      if (res.message) providerNotes.push(res.message);

      for (const cand of res.candidates) {
        if (job.filters.requireWebsite && !cand.website) continue;
        if (job.filters.requireEmail && !cand.email) continue;
        if (job.filters.requirePhone && !cand.phone) continue;
        allCandidates.push(cand);
      }

      job.progress = Math.min(80, Math.round(((idx + 1) / sources.length) * 70) + 10);
      await job.save();
    }

    let duplicateCount = 0;
    const limited = allCandidates.slice(0, job.filters.maxResults || 25);

    for (const cand of limited) {
      const dups = await findDuplicateBuyers(payload.organizationId, {
        companyName: cand.companyName,
        contactName: cand.contactName,
        email: cand.email,
        phone: cand.phone,
        website: cand.website,
        country: cand.country,
        city: cand.city,
        providerExternalId: cand.providerExternalId,
        dataProvider: cand.provider,
      });

      const isDup = dups.length > 0;
      if (isDup) duplicateCount++;

      await SearchResult.create({
        organizationId: payload.organizationId,
        searchJobId: job._id,
        ...cand,
        isDuplicate: isDup,
        existingBuyerId: dups[0]?.buyer._id,
      });
    }

    job.status = 'completed';
    job.progress = 100;
    job.totalFound = limited.length;
    job.duplicateCount = duplicateCount;
    job.apiCreditsUsed = creditsUsed;
    job.estimatedCostUsd = Number(estimatedCostUsd.toFixed(4));
    job.errorMessage = limited.length === 0 && providerNotes.length ? providerNotes.join(' | ') : undefined;
    job.completedAt = new Date();
    await job.save();

    await logActivity({
      organizationId: payload.organizationId,
      userId: payload.userId,
      type: 'search_completed',
      title: `Buyer search finished (${limited.length} results)`,
      description: job.errorMessage || `Sources: ${sources.join(', ')}`,
    });

    await createNotification({
      organizationId: payload.organizationId,
      userId: payload.userId,
      type: limited.length > 0 ? 'success' : 'warning',
      title: 'Buyer Discovery Search Completed',
      message:
        limited.length > 0
          ? `Found ${limited.length} buyer candidates (${duplicateCount} duplicates flagged).`
          : job.errorMessage || 'No results matched your filters.',
      link: '/discovery',
    });
  });

  registerQueueHandler<BulkVerifyPayload>('email-verification', async (payload) => {
    const buyers = await Buyer.find({
      _id: { $in: payload.buyerIds },
      organizationId: payload.organizationId,
      isMerged: false,
      email: { $exists: true, $ne: '' },
    });

    let validated = 0;
    let invalid = 0;
    for (const b of buyers) {
      if (!b.email) continue;
      const res = await validateEmailAddress({
        organizationId: payload.organizationId,
        email: b.email,
        buyerId: b._id.toString(),
        skipDnsLookup: payload.skipDnsLookup,
      });
      if (res.status === 'Validated') validated++;
      if (res.status === 'Invalid') invalid++;
    }

    await createNotification({
      organizationId: payload.organizationId,
      userId: payload.userId,
      type: 'info',
      title: 'Bulk Email Verification Finished',
      message: `Processed ${buyers.length} buyers: ${validated} validated, ${invalid} invalid.`,
      link: '/verification',
    });
  });

  registerQueueHandler<CampaignSendPayload>('campaign-outreach', async (payload) => {
    const campaign = await Campaign.findOne({
      _id: payload.campaignId,
      organizationId: payload.organizationId,
    });
    if (!campaign || campaign.status !== 'running') {
      return;
    }

    const recipient = await CampaignRecipient.findOne({
      _id: payload.recipientRecordId,
      organizationId: payload.organizationId,
    });
    if (!recipient || !['queued', 'pending'].includes(recipient.status)) {
      return; // Idempotent skip: already sent, cancelled, or suppressed
    }

    const buyer = await Buyer.findOne({
      _id: recipient.buyerId,
      organizationId: payload.organizationId,
    });
    if (
      !buyer ||
      !buyer.email ||
      buyer.emailStatus === 'Invalid' ||
      ['Unsubscribed', 'Replied', 'Not Interested'].includes(buyer.leadStatus)
    ) {
      recipient.status = 'suppressed';
      await recipient.save();
      return;
    }

    const suppressed = await SuppressionList.exists({
      organizationId: payload.organizationId,
      email: recipient.normalizedEmail,
    });
    if (suppressed) {
      recipient.status = 'suppressed';
      await recipient.save();
      return;
    }

    // For follow-up steps, abort if earlier step already got a reply or bounce
    if (recipient.step > 1) {
      const priorRepliedOrBounced = await CampaignRecipient.exists({
        campaignId: campaign._id,
        buyerId: buyer._id,
        status: { $in: ['replied', 'bounced', 'unsubscribed'] },
      });
      if (priorRepliedOrBounced) {
        recipient.status = 'cancelled';
        await recipient.save();
        return;
      }
    }

    try {
      const history = await sendOrDraftBuyerEmail({
        organizationId: payload.organizationId,
        userId: payload.userId,
        userName: payload.userName,
        buyerId: buyer._id.toString(),
        subject: recipient.personalizedSubject,
        bodyHtml: recipient.personalizedBodyHtml,
        bodyText: recipient.personalizedBodyText,
        attachmentIds: campaign.attachmentIds.map((id) => id.toString()),
        mode: 'send',
        campaignId: campaign._id.toString(),
        recipientRecordId: recipient._id.toString(),
        followUpNumber: recipient.step - 1,
      });

      recipient.status = 'sent';
      recipient.sentAt = new Date();
      recipient.providerMessageId = history.providerMessageId;
      recipient.threadId = history.threadId;
      await recipient.save();

      await Campaign.updateOne(
        { _id: campaign._id },
        { $inc: { 'metrics.sent': 1, 'metrics.queued': -1 } }
      );

      // Schedule step 2 follow-up if configured
      if (recipient.step === 1 && campaign.followUpConfig?.enabled && campaign.followUpConfig.bodyText) {
        const followUpKey = `${campaign._id.toString()}:${buyer._id.toString()}:2`;
        const followUpDoc = await CampaignRecipient.findOneAndUpdate(
          { idempotencyKey: followUpKey },
          {
            $setOnInsert: {
              organizationId: payload.organizationId,
              campaignId: campaign._id,
              buyerId: buyer._id,
              email: buyer.email,
              normalizedEmail: buyer.email.toLowerCase(),
              step: 2,
              idempotencyKey: followUpKey,
              personalizedSubject:
                campaign.followUpConfig.subject || `Following up: ${recipient.personalizedSubject}`,
              personalizedBodyText: campaign.followUpConfig.bodyText,
              personalizedBodyHtml: `<p>${campaign.followUpConfig.bodyText.replace(/\n/g, '</p><p>')}</p>`,
              status: 'queued',
              scheduledAt: new Date(
                Date.now() + (campaign.followUpConfig.delayDays || 4) * 86400 * 1000
              ),
            },
          },
          { upsert: true, new: true }
        );
        await enqueueJob(
          'campaign-outreach',
          followUpKey,
          {
            organizationId: payload.organizationId,
            campaignId: campaign._id.toString(),
            recipientRecordId: followUpDoc._id.toString(),
            userId: payload.userId,
            userName: payload.userName,
          },
          { delayMs: (campaign.followUpConfig.delayDays || 4) * 86400 * 1000 }
        );
      }

      // Check if all queued items finished
      const remaining = await CampaignRecipient.countDocuments({
        campaignId: campaign._id,
        status: { $in: ['pending', 'queued'] },
      });
      if (remaining === 0) {
        await Campaign.updateOne(
          { _id: campaign._id },
          { $set: { status: 'completed', completedAt: new Date() } }
        );
      }
    } catch (err) {
      recipient.status = 'failed';
      recipient.errorMessage = err instanceof Error ? err.message : 'Send failed';
      await recipient.save();
      await Campaign.updateOne(
        { _id: campaign._id },
        { $inc: { 'metrics.failed': 1, 'metrics.queued': -1 } }
      );
    }
  });
}
