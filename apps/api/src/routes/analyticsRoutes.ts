import { Router } from 'express';
import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { requireAuth, requirePermission } from '../middleware/auth';
import {
  Activity,
  ApiUsageLog,
  Buyer,
  Campaign,
  EmailHistory,
  Notification,
  SearchJob,
} from '../models';
import { sendSuccess } from '../utils/response';
import { sanitizeSpreadsheetCell } from '../utils/sanitize';

const router = Router();
router.use(requireAuth);

function buildDashboardBuyerFilter(
  organizationId: string,
  query: Record<string, unknown>
): Record<string, unknown> {
  const filter: Record<string, unknown> = {
    organizationId: new mongoose.Types.ObjectId(organizationId),
    isMerged: false,
  };
  if (typeof query.country === 'string' && query.country) filter.country = query.country;
  if (
    typeof query.productId === 'string' &&
    mongoose.Types.ObjectId.isValid(query.productId)
  ) {
    filter.productId = new mongoose.Types.ObjectId(query.productId);
  }
  if (
    typeof query.teamMemberId === 'string' &&
    mongoose.Types.ObjectId.isValid(query.teamMemberId)
  ) {
    filter.assignedTo = new mongoose.Types.ObjectId(query.teamMemberId);
  }
  if (query.startDate || query.endDate) {
    const dateRange: Record<string, Date> = {};
    if (typeof query.startDate === 'string' && query.startDate) {
      dateRange.$gte = new Date(query.startDate);
    }
    if (typeof query.endDate === 'string' && query.endDate) {
      dateRange.$lte = new Date(query.endDate);
    }
    if (Object.keys(dateRange).length > 0) filter.createdAt = dateRange;
  }
  if (query.dataScope === 'live') filter.isDemo = false;
  if (query.dataScope === 'demo') filter.isDemo = true;
  return filter;
}

router.get('/dashboard', requirePermission('analytics:read'), async (req, res, next) => {
  try {
    const orgId = new mongoose.Types.ObjectId(req.auth!.organizationId);
    const buyerFilter = buildDashboardBuyerFilter(req.auth!.organizationId, req.query);

    const emailFilter: Record<string, unknown> = { organizationId: orgId };
    if (
      typeof req.query.campaignId === 'string' &&
      mongoose.Types.ObjectId.isValid(req.query.campaignId)
    ) {
      emailFilter.campaignId = new mongoose.Types.ObjectId(req.query.campaignId);
    }

    const [
      totalBuyers,
      demoBuyers,
      verifiedEmails,
      invalidEmails,
      unverifiedEmails,
      qualifiedBuyers,
      highPriorityLeads,
      mergedDuplicates,
      searchDuplicatesAgg,
      emailsSent,
      emailsBounced,
      repliesReceived,
      interestedBuyers,
      activeCampaigns,
      convertedClients,
      countryDist,
      categoryDist,
      monthlyLeads,
      campaignPerf,
      funnelAgg,
      apiUsageAgg,
      recentActivities,
    ] = await Promise.all([
      Buyer.countDocuments(buyerFilter),
      Buyer.countDocuments({ ...buyerFilter, isDemo: true }),
      Buyer.countDocuments({ ...buyerFilter, emailStatus: 'Validated' }),
      Buyer.countDocuments({ ...buyerFilter, emailStatus: 'Invalid' }),
      Buyer.countDocuments({
        ...buyerFilter,
        emailStatus: { $in: ['Not verified', 'Unknown'] },
      }),
      Buyer.countDocuments({
        ...buyerFilter,
        leadStatus: {
          $in: [
            'Qualified',
            'Contacted',
            'Replied',
            'Interested',
            'Meeting Scheduled',
            'Negotiation',
            'Converted',
          ],
        },
      }),
      Buyer.countDocuments({ ...buyerFilter, priority: 'Hot lead' }),
      Buyer.countDocuments({ organizationId: orgId, isMerged: true }),
      SearchJob.aggregate([
        { $match: { organizationId: orgId } },
        { $group: { _id: null, total: { $sum: '$duplicateCount' } } },
      ]),
      EmailHistory.countDocuments({
        ...emailFilter,
        status: { $in: ['sent', 'replied', 'bounced'] },
      }),
      EmailHistory.countDocuments({ ...emailFilter, status: 'bounced' }),
      EmailHistory.countDocuments({ ...emailFilter, status: 'replied' }),
      Buyer.countDocuments({
        ...buyerFilter,
        leadStatus: { $in: ['Interested', 'Meeting Scheduled', 'Negotiation'] },
      }),
      Campaign.countDocuments({ organizationId: orgId, status: { $in: ['running', 'scheduled'] } }),
      Buyer.countDocuments({ ...buyerFilter, leadStatus: 'Converted' }),
      Buyer.aggregate([
        { $match: buyerFilter },
        { $group: { _id: { $ifNull: ['$country', 'Unspecified'] }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      Buyer.aggregate([
        { $match: buyerFilter },
        { $group: { _id: '$buyerType', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Buyer.aggregate([
        { $match: buyerFilter },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            leads: { $sum: 1 },
            verified: {
              $sum: { $cond: [{ $eq: ['$emailStatus', 'Validated'] }, 1, 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 12 },
      ]),
      Campaign.find({ organizationId: orgId })
        .select('name status metrics createdAt')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      Buyer.aggregate([
        { $match: buyerFilter },
        { $group: { _id: '$leadStatus', count: { $sum: 1 } } },
      ]),
      ApiUsageLog.aggregate([
        { $match: { organizationId: orgId } },
        {
          $group: {
            _id: '$providerKey',
            calls: { $sum: 1 },
            credits: { $sum: '$creditsUsed' },
            costUsd: { $sum: '$estimatedCostUsd' },
          },
        },
      ]),
      Activity.find({ organizationId: orgId }).sort({ createdAt: -1 }).limit(15).lean(),
    ]);

    const duplicateRecordsPrevented =
      mergedDuplicates + ((searchDuplicatesAgg[0]?.total as number) || 0);

    sendSuccess(res, {
      dataComposition: {
        totalBuyers,
        demoBuyers,
        liveBuyers: totalBuyers - demoBuyers,
      },
      summaryCards: {
        totalBuyersDiscovered: totalBuyers,
        verifiedBusinessEmails: verifiedEmails,
        invalidEmails,
        unverifiedEmails,
        qualifiedBuyers,
        highPriorityLeads,
        duplicateRecordsPrevented,
        emailsSent,
        emailsBounced,
        repliesReceived,
        interestedBuyers,
        activeCampaigns,
        convertedClients,
      },
      charts: {
        countryDistribution: countryDist.map((d) => ({ country: d._id, count: d.count })),
        categoryDistribution: categoryDist.map((d) => ({ category: d._id, count: d.count })),
        monthlyLeadGeneration: monthlyLeads.map((m) => ({
          month: m._id,
          leads: m.leads,
          verified: m.verified,
        })),
        emailCampaignPerformance: campaignPerf.map((c) => ({
          name: c.name,
          sent: c.metrics.sent,
          replied: c.metrics.replied,
          bounced: c.metrics.bounced,
        })),
        leadConversionFunnel: funnelAgg.map((f) => ({ stage: f._id, count: f.count })),
        apiUsageAndCost: apiUsageAgg.map((a) => ({
          provider: a._id,
          calls: a.calls,
          credits: a.credits,
          costUsd: Number((a.costUsd || 0).toFixed(4)),
        })),
      },
      recentActivities,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/api-usage', requirePermission('analytics:read'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {
      organizationId: new mongoose.Types.ObjectId(req.auth!.organizationId),
    };
    if (typeof req.query.provider === 'string' && req.query.provider) {
      filter.providerKey = req.query.provider;
    }
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }
    const logs = await ApiUsageLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    sendSuccess(res, logs);
  } catch (err) {
    next(err);
  }
});

router.get('/duplicates', requirePermission('analytics:read'), async (req, res, next) => {
  try {
    const orgId = new mongoose.Types.ObjectId(req.auth!.organizationId);
    const [mergedBuyers, searchDuplicates] = await Promise.all([
      Buyer.find({ organizationId: orgId, isMerged: true })
        .populate('mergedIntoId', 'companyName buyerCode')
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean(),
      SearchJob.find({ organizationId: orgId, duplicateCount: { $gt: 0 } })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);
    sendSuccess(res, { mergedBuyers, searchDuplicates });
  } catch (err) {
    next(err);
  }
});

router.get('/reports', requirePermission('analytics:read'), async (req, res, next) => {
  try {
    const orgId = new mongoose.Types.ObjectId(req.auth!.organizationId);
    const buyerFilter = buildDashboardBuyerFilter(req.auth!.organizationId, req.query);

    const [
      byCountry,
      byProduct,
      byIndustry,
      bySource,
      totalBuyers,
      verifiedCount,
      mergedCount,
      convertedCount,
      qualifiedCount,
      emailStats,
      apiCostAgg,
      teamPerf,
    ] = await Promise.all([
      Buyer.aggregate([
        { $match: buyerFilter },
        { $group: { _id: { $ifNull: ['$country', 'Unspecified'] }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Buyer.aggregate([
        { $match: buyerFilter },
        {
          $lookup: {
            from: 'Products',
            localField: 'productId',
            foreignField: '_id',
            as: 'product',
          },
        },
        {
          $group: {
            _id: { $ifNull: [{ $arrayElemAt: ['$product.name', 0] }, 'Unassigned'] },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),
      Buyer.aggregate([
        { $match: buyerFilter },
        { $group: { _id: { $ifNull: ['$industry', 'Unspecified'] }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Buyer.aggregate([
        { $match: buyerFilter },
        {
          $group: {
            _id: { $ifNull: ['$researchSource', '$dataProvider'] },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),
      Buyer.countDocuments(buyerFilter),
      Buyer.countDocuments({ ...buyerFilter, emailStatus: 'Validated' }),
      Buyer.countDocuments({ organizationId: orgId, isMerged: true }),
      Buyer.countDocuments({ ...buyerFilter, leadStatus: 'Converted' }),
      Buyer.countDocuments({
        ...buyerFilter,
        leadStatus: { $in: ['Qualified', 'Interested', 'Meeting Scheduled', 'Negotiation', 'Converted'] },
      }),
      EmailHistory.aggregate([
        { $match: { organizationId: orgId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      ApiUsageLog.aggregate([
        { $match: { organizationId: orgId } },
        { $group: { _id: null, totalCostUsd: { $sum: '$estimatedCostUsd' }, totalCredits: { $sum: '$creditsUsed' } } },
      ]),
      Buyer.aggregate([
        { $match: buyerFilter },
        {
          $lookup: {
            from: 'Users',
            localField: 'assignedTo',
            foreignField: '_id',
            as: 'user',
          },
        },
        {
          $group: {
            _id: { $ifNull: [{ $arrayElemAt: ['$user.name', 0] }, 'Unassigned'] },
            totalLeads: { $sum: 1 },
            converted: {
              $sum: { $cond: [{ $eq: ['$leadStatus', 'Converted'] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    const sent = emailStats.find((s) => s._id === 'sent')?.count || 0;
    const replied = emailStats.find((s) => s._id === 'replied')?.count || 0;
    const bounced = emailStats.find((s) => s._id === 'bounced')?.count || 0;
    const totalOutreach = sent + replied + bounced;
    const totalApiCost = apiCostAgg[0]?.totalCostUsd || 0;

    sendSuccess(res, {
      kpis: {
        totalBuyers,
        verificationSuccessRate: totalBuyers ? Number(((verifiedCount / totalBuyers) * 100).toFixed(1)) : 0,
        duplicatePercentage:
          totalBuyers + mergedCount
            ? Number(((mergedCount / (totalBuyers + mergedCount)) * 100).toFixed(1))
            : 0,
        campaignReplyRate: totalOutreach ? Number(((replied / totalOutreach) * 100).toFixed(1)) : 0,
        bounceRate: totalOutreach ? Number(((bounced / totalOutreach) * 100).toFixed(1)) : 0,
        qualifiedLeads: qualifiedCount,
        clientConversionRate: totalBuyers ? Number(((convertedCount / totalBuyers) * 100).toFixed(1)) : 0,
        apiCostPerLeadUsd: totalBuyers ? Number((totalApiCost / totalBuyers).toFixed(4)) : 0,
      },
      breakdowns: {
        byCountry,
        byProduct,
        byIndustry,
        bySource,
        teamPerformance: teamPerf,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/export', requirePermission('buyers:export'), async (req, res, next) => {
  try {
    const orgId = new mongoose.Types.ObjectId(req.auth!.organizationId);
    const buyers = await Buyer.find({ organizationId: orgId, isMerged: false }).lean();

    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Analytics Summary');
    sheet.columns = [
      { header: 'Country', key: 'country', width: 22 },
      { header: 'Total Leads', key: 'total', width: 14 },
      { header: 'Verified Emails', key: 'verified', width: 16 },
      { header: 'Converted', key: 'converted', width: 14 },
    ];
    sheet.getRow(1).font = { bold: true };

    const byCountry = new Map<string, { total: number; verified: number; converted: number }>();
    for (const b of buyers) {
      const c = b.country || 'Unspecified';
      const entry = byCountry.get(c) || { total: 0, verified: 0, converted: 0 };
      entry.total++;
      if (b.emailStatus === 'Validated') entry.verified++;
      if (b.leadStatus === 'Converted') entry.converted++;
      byCountry.set(c, entry);
    }
    for (const [country, stats] of byCountry.entries()) {
      sheet.addRow({
        country: sanitizeSpreadsheetCell(country),
        ...stats,
      });
    }

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="analytics-report.xlsx"');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

router.get('/notifications', async (req, res, next) => {
  try {
    const list = await Notification.find({
      organizationId: req.auth!.organizationId,
      userId: req.auth!.userId,
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/:id/read', async (req, res, next) => {
  try {
    await Notification.updateOne(
      { _id: req.params.id, userId: req.auth!.userId },
      { $set: { read: true, readAt: new Date() } }
    );
    sendSuccess(res, { read: true });
  } catch (err) {
    next(err);
  }
});

export default router;
