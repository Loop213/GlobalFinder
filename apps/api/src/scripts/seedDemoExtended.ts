import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { env } from '../config/env';
import {
  Activity,
  ApiUsageLog,
  Buyer,
  BuyerSource,
  Campaign,
  Company,
  EmailHistory,
  EmailValidation,
  Organization,
  Product,
  SearchJob,
  SuppressionList,
  User,
} from '../models';
import { calculateLeadScore } from '../services/leadScoringService';
import { normalizeCompanyName, normalizeDomain } from '../utils/sanitize';

async function seedExtendedDemo() {
  await connectDatabase(env.MONGODB_URI);

  const org = await Organization.findOne({ slug: 'demo-global-exports' });
  if (!org) {
    console.log('[SeedExtended] Run `npm run seed` first.');
    await disconnectDatabase();
    return;
  }

  const users = await User.find({ organizationId: org._id }).lean();
  const adminUser = users.find((u) => u.role === 'org_admin') || users[0];
  const bdUser = users.find((u) => u.role === 'bd_manager') || adminUser;
  const researchUser = users.find((u) => u.role === 'research_exec') || adminUser;

  // Ensure 4 demo products/services
  let singingBowls = await Product.findOne({
    organizationId: org._id,
    name: 'Hand-Hammered Tibetan Singing Bowls',
  });
  let itStaffing = await Product.findOne({
    organizationId: org._id,
    name: 'US IT Contract & Permanent Staffing',
  });

  const lamps =
    (await Product.findOne({ organizationId: org._id, name: 'Artisan Brass & Wooden Table Lamps' })) ||
    (await Product.create({
      organizationId: org._id,
      createdBy: adminUser._id,
      name: 'Artisan Brass & Wooden Table Lamps',
      offeringType: 'product',
      category: 'Home Decor & Lighting',
      subcategory: 'Table & Ambient Lamps',
      description:
        'Handcrafted solid mango wood and antique brass table lamps engineered for boutique hotels, showrooms, and interior retailers.',
      priceRange: '$32 - $110 USD / unit',
      minimumOrderQuantity: 40,
      manufacturingCountry: 'India',
      targetCountries: ['United States', 'United Kingdom', 'France', 'Netherlands', 'Australia'],
      keywords: ['wooden lamps wholesale', 'brass table lamp importer', 'boutique lighting showroom'],
      targetBuyerCategories: ['Home decor showroom', 'Importer', 'Wholesaler', 'Retailer'],
      hsCode: '9405.29',
      uniqueSellingPoints: [
        'UL/CE certified wiring harnesses for US and EU markets',
        'Custom shade textiles and finish options for hospitality projects',
      ],
      businessWebsite: 'https://demo-exporter.example.com/lamps',
      isDemo: true,
    }));

  const textiles =
    (await Product.findOne({ organizationId: org._id, name: 'Organic Handloom Cotton Throws' })) ||
    (await Product.create({
      organizationId: org._id,
      createdBy: adminUser._id,
      name: 'Organic Handloom Cotton Throws',
      offeringType: 'product',
      category: 'Textiles & Home Linens',
      subcategory: 'Throws & Blankets',
      description:
        'GOTS-certified organic handloom cotton throws and meditation shawls for eco-conscious retailers and wellness spas.',
      priceRange: '$14 - $38 USD / piece',
      minimumOrderQuantity: 100,
      manufacturingCountry: 'India',
      targetCountries: ['Germany', 'United States', 'Canada', 'Australia', 'Singapore'],
      keywords: ['organic cotton throws wholesale', 'sustainable home textiles', 'yoga blanket bulk'],
      targetBuyerCategories: ['Wholesaler', 'E-commerce company', 'Wellness store', 'Distributor'],
      hsCode: '6301.30',
      uniqueSellingPoints: ['GOTS organic dyed yarns', 'Low-waste recycled kraft retail packaging'],
      businessWebsite: 'https://demo-exporter.example.com/textiles',
      isDemo: true,
    }));

  if (!singingBowls) {
    singingBowls = await Product.findOne({ organizationId: org._id });
  }
  if (!itStaffing) {
    itStaffing = singingBowls;
  }

  const demoRecords = [
    {
      code: 'DEMO-006',
      companyName: 'Austin Mindful Living Boutique (Demo)',
      contactName: 'Hannah Brooks',
      designation: 'Store Owner & Buyer',
      buyerType: 'Wellness store' as const,
      email: 'hannah@austin-mindful-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+15125550114',
      website: 'https://austin-mindful-demo.example.com',
      country: 'United States',
      state: 'Texas',
      city: 'Austin',
      industry: 'Holistic Retail',
      product: singingBowls!,
      leadStatus: 'Meeting Scheduled' as const,
      assigned: bdUser._id,
      monthsAgo: 3,
      evidence: ['Carries meditation cushions, incense, and sound healing accessories'],
    },
    {
      code: 'DEMO-007',
      companyName: 'Nordic Aura Home Showrooms BV (Demo)',
      contactName: 'Soren Lindqvist',
      designation: 'Head of Merchandising',
      buyerType: 'Home decor showroom' as const,
      email: 'soren@nordicaura-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+31205550148',
      website: 'https://nordicaura-demo.example.com',
      country: 'Netherlands',
      state: 'North Holland',
      city: 'Amsterdam',
      industry: 'Interior Design & Showrooms',
      product: lamps,
      leadStatus: 'Negotiation' as const,
      assigned: bdUser._id,
      monthsAgo: 3,
      evidence: ['Wholesale showroom sourcing handcrafted brass lighting across Benelux'],
    },
    {
      code: 'DEMO-008',
      companyName: 'Parisian Atelier Maison SARL (Demo)',
      contactName: 'Camille Laurent',
      designation: 'Import Purchasing Lead',
      buyerType: 'Importer' as const,
      email: 'camille@ateliermaison-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+33142550172',
      website: 'https://ateliermaison-demo.example.com',
      country: 'France',
      state: 'Ile-de-France',
      city: 'Paris',
      industry: 'Home Decor Imports',
      product: lamps,
      leadStatus: 'Qualified' as const,
      assigned: researchUser._id,
      monthsAgo: 2,
      evidence: ['Imports artisan wooden & metal lamps from South Asia for French boutiques'],
    },
    {
      code: 'DEMO-009',
      companyName: 'Harbour Yoga & Spa Wholesale Pty (Demo)',
      contactName: 'Liam OConnor',
      designation: 'Procurement Manager',
      buyerType: 'Wholesaler' as const,
      email: 'liam@harbouryoga-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+6125550192',
      website: 'https://harbouryoga-demo.example.com',
      country: 'Australia',
      state: 'New South Wales',
      city: 'Sydney',
      industry: 'Wellness Distribution',
      product: singingBowls!,
      leadStatus: 'Replied' as const,
      assigned: bdUser._id,
      monthsAgo: 2,
      evidence: ['Supplies 90+ yoga studios across NSW and Victoria'],
    },
    {
      code: 'DEMO-010',
      companyName: 'Desert Crescent Hospitality Supply (Demo)',
      contactName: 'Tariq Al-Mansoor',
      designation: 'FF&E Sourcing Director',
      buyerType: 'Distributor' as const,
      email: 'sales@desertcrescent-demo.example.com',
      emailStatus: 'Catch-all' as const,
      phone: '+97145550165',
      website: 'https://desertcrescent-demo.example.com',
      country: 'United Arab Emirates',
      state: 'Dubai',
      city: 'Dubai',
      industry: 'Hospitality & Decor Distribution',
      product: lamps,
      leadStatus: 'Contacted' as const,
      assigned: bdUser._id,
      monthsAgo: 2,
      evidence: ['Distributes boutique hotel lighting and organic linens across GCC'],
    },
    {
      code: 'DEMO-011',
      companyName: 'Silicon Valley FinOps Corp (Demo)',
      contactName: 'Priya Nair',
      designation: 'VP Talent Acquisition',
      buyerType: 'Direct client' as const,
      email: 'priya.nair@svfinops-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+14085550127',
      website: 'https://svfinops-demo.example.com',
      country: 'United States',
      state: 'California',
      city: 'San Jose',
      industry: 'FinTech SaaS',
      product: itStaffing!,
      leadStatus: 'Converted' as const,
      assigned: adminUser._id,
      monthsAgo: 2,
      evidence: ['Active engineering hiring across React, Node.js, and AWS data roles'],
    },
    {
      code: 'DEMO-012',
      companyName: 'Lion City Tech Recruiting Pte (Demo)',
      contactName: 'Wei Ming Tan',
      designation: 'Managing Partner',
      buyerType: 'Recruitment agency' as const,
      email: 'weiming@lioncity-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+6565550188',
      website: 'https://lioncity-demo.example.com',
      country: 'Singapore',
      state: 'Singapore',
      city: 'Singapore',
      industry: 'Executive IT Recruitment',
      product: itStaffing!,
      leadStatus: 'Interested' as const,
      assigned: bdUser._id,
      monthsAgo: 1,
      evidence: ['Seeking cross-border engineering bench and contract staffing partners'],
    },
    {
      code: 'DEMO-013',
      companyName: 'EcoLoom Direct E-Commerce GmbH (Demo)',
      contactName: 'Katrin Hoffmann',
      designation: 'Category Buyer',
      buyerType: 'E-commerce company' as const,
      email: 'katrin@ecoloom-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+49305550143',
      website: 'https://ecoloom-demo.example.com',
      country: 'Germany',
      state: 'Berlin',
      city: 'Berlin',
      industry: 'Sustainable E-Commerce',
      product: textiles,
      leadStatus: 'Qualified' as const,
      assigned: researchUser._id,
      monthsAgo: 1,
      evidence: ['Online marketplace specializing in GOTS-certified home textiles'],
    },
    {
      code: 'DEMO-014',
      companyName: 'Cascadia Natural Living Co-op (Demo)',
      contactName: 'Noah Callahan',
      designation: 'Merchandise Buyer',
      buyerType: 'Retailer' as const,
      email: '',
      emailStatus: 'Not verified' as const,
      phone: '+16045550171',
      website: 'https://cascadia-demo.example.com',
      country: 'Canada',
      state: 'British Columbia',
      city: 'Vancouver',
      industry: 'Natural Lifestyle Retail',
      product: textiles,
      leadStatus: 'Researching' as const,
      assigned: researchUser._id,
      monthsAgo: 1,
      evidence: ['Listed on BC retail directory; email research pending'],
    },
    {
      code: 'DEMO-015',
      companyName: 'Manchester Homeware Traders (Demo)',
      contactName: 'Oliver Grant',
      designation: 'Buying Assistant',
      buyerType: 'Wholesaler' as const,
      email: 'info@manchester-homeware-demo.example.com',
      emailStatus: 'Unknown' as const,
      phone: '+441615550129',
      website: 'https://manchester-homeware-demo.example.com',
      country: 'United Kingdom',
      state: 'England',
      city: 'Manchester',
      industry: 'Homeware Wholesale',
      product: lamps,
      leadStatus: 'New' as const,
      assigned: researchUser._id,
      monthsAgo: 1,
      evidence: ['Exhibitor at UK Autumn Home & Gift trade show'],
    },
    {
      code: 'DEMO-016',
      companyName: 'bounced-old-vendor-demo.example',
      contactName: 'Legacy Contact',
      designation: 'Purchasing',
      buyerType: 'Retailer' as const,
      email: 'bounce-test@invalid-demo-host.example',
      emailStatus: 'Invalid' as const,
      phone: '+12125550101',
      website: 'https://bounced-vendor-demo.example.com',
      country: 'United States',
      state: 'New York',
      city: 'New York City',
      industry: 'Gift Retail',
      product: singingBowls!,
      leadStatus: 'Not Interested' as const,
      assigned: bdUser._id,
      monthsAgo: 1,
      evidence: ['Hard-bounced during prior test outreach; auto-suppressed'],
    },
    {
      code: 'DEMO-017',
      companyName: 'Lone Star Cloud Talent Group (Demo)',
      contactName: 'Rachel Alvarez',
      designation: 'Director of Delivery',
      buyerType: 'Staffing company' as const,
      email: 'rachel@lonestar-talent-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+12145550155',
      website: 'https://lonestar-talent-demo.example.com',
      country: 'United States',
      state: 'Texas',
      city: 'Dallas',
      industry: 'IT Staffing',
      product: itStaffing!,
      leadStatus: 'Interested' as const,
      assigned: bdUser._id,
      monthsAgo: 0,
      evidence: ['Requests C2C cloud & DevOps contractors for Dallas enterprise clients'],
    },
    {
      code: 'DEMO-018',
      companyName: 'Melbourne Sound & Zen Studio (Demo)',
      contactName: 'Maya Singh',
      designation: 'Founder',
      buyerType: 'Wellness store' as const,
      email: 'maya@melbournezen-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+6135550164',
      website: 'https://melbournezen-demo.example.com',
      country: 'Australia',
      state: 'Victoria',
      city: 'Melbourne',
      industry: 'Sound Therapy & Wellness',
      product: singingBowls!,
      leadStatus: 'Verified' as const,
      assigned: researchUser._id,
      monthsAgo: 0,
      evidence: ['Runs weekly sound bath workshops and retail shop'],
    },
  ];

  const createdBuyerDocs = [];
  for (const item of demoRecords) {
    const existing = await Buyer.findOne({ organizationId: org._id, buyerCode: item.code });
    if (existing) {
      createdBuyerDocs.push(existing);
      continue;
    }

    const company = await Company.create({
      organizationId: org._id,
      name: item.companyName,
      normalizedName: normalizeCompanyName(item.companyName),
      website: item.website,
      normalizedDomain: normalizeDomain(item.website),
      industry: item.industry,
      country: item.country,
      state: item.state,
      city: item.city,
      isDemo: true,
    });

    const scoreRes = calculateLeadScore(
      {
        companyName: item.companyName,
        buyerType: item.buyerType,
        email: item.email || undefined,
        emailStatus: item.emailStatus,
        phone: item.phone,
        phoneValid: true,
        website: item.website,
        country: item.country,
        city: item.city,
        relevanceEvidence: item.evidence,
        relevantProducts: [item.product.name],
      },
      item.product,
      org.scoringWeights
    );

    const createdDate = new Date();
    createdDate.setMonth(createdDate.getMonth() - item.monthsAgo);

    const buyer = await Buyer.create({
      organizationId: org._id,
      companyId: company._id,
      productId: item.product._id,
      assignedTo: item.assigned,
      createdBy: adminUser._id,
      buyerCode: item.code,
      companyName: item.companyName,
      normalizedCompanyName: normalizeCompanyName(item.companyName),
      contactName: item.contactName,
      designation: item.designation,
      industry: item.industry,
      buyerType: item.buyerType,
      website: item.website,
      normalizedDomain: normalizeDomain(item.website),
      email: item.email || undefined,
      normalizedEmail: item.email ? item.email.toLowerCase() : undefined,
      emailStatus: item.emailStatus,
      emailValidationReason:
        item.emailStatus === 'Validated'
          ? 'Demo validated record (MX & format verified)'
          : item.emailStatus === 'Invalid'
            ? 'Demo invalid/bounced mailbox'
            : 'Demo verification record',
      lastVerifiedAt: item.emailStatus !== 'Not verified' ? createdDate : undefined,
      phone: item.phone,
      normalizedPhone: item.phone,
      phoneValid: true,
      country: item.country,
      state: item.state,
      city: item.city,
      relevantProducts: [item.product.name],
      sourceUrl: item.website,
      dataProvider: 'manual',
      researchSource: 'Demo Dataset (Fictional)',
      relevanceEvidence: item.evidence,
      leadScore: scoreRes.leadScore,
      priority: scoreRes.priority,
      scoreBreakdown: scoreRes.breakdown,
      leadStatus: item.leadStatus,
      tags: ['demo-record', item.country.toLowerCase().replace(/\s+/g, '-')],
      isDemo: true,
      createdAt: createdDate,
      updatedAt: createdDate,
    });

    // Preserve backdated createdAt for multi-month chart
    await mongoose.connection.db
      ?.collection('Buyers')
      .updateOne({ _id: buyer._id }, { $set: { createdAt: createdDate } });

    await BuyerSource.create({
      organizationId: org._id,
      buyerId: buyer._id,
      dataProvider: 'manual',
      researchSource: 'Demo Dataset (Fictional)',
      sourceUrl: item.website,
      collectedBy: adminUser._id,
    });

    if (item.email) {
      await EmailValidation.create({
        organizationId: org._id,
        buyerId: buyer._id,
        email: item.email,
        normalizedEmail: item.email.toLowerCase(),
        status: item.emailStatus,
        method: 'syntax+domain+mx',
        reason:
          item.emailStatus === 'Validated'
            ? 'Demo MX verified (domain mail routing confirmed)'
            : 'Demo validation sample',
        confidence: item.emailStatus === 'Validated' ? 80 : 45,
        checks: {
          syntaxValid: true,
          domainValid: true,
          hasMxRecords: item.emailStatus !== 'Invalid',
          mxHosts: item.emailStatus !== 'Invalid' ? ['mx.demo.example.com'] : [],
          isDisposable: false,
          isRoleBased: item.email.startsWith('info@') || item.email.startsWith('sales@'),
          isDuplicate: false,
          externalApiChecked: false,
        },
        verifiedAt: createdDate,
      });
    }

    createdBuyerDocs.push(buyer);
  }

  // Add merged duplicate demo records & search duplicate record
  const primaryBuyer = await Buyer.findOne({ organizationId: org._id, buyerCode: 'DEMO-001' });
  if (primaryBuyer) {
    const dupExists = await Buyer.findOne({ organizationId: org._id, buyerCode: 'DEMO-DUP-1' });
    if (!dupExists) {
      await Buyer.create({
        organizationId: org._id,
        productId: singingBowls!._id,
        buyerCode: 'DEMO-DUP-1',
        companyName: 'Lotus Sound & Wellness (Duplicate Demo)',
        normalizedCompanyName: 'lotus sound wellness',
        email: 'elena.vance@lotus-wellness-demo.example.com',
        normalizedEmail: 'elena.vance@lotus-wellness-demo.example.com',
        country: 'United States',
        city: 'Houston',
        buyerType: 'Wellness store',
        leadScore: 70,
        priority: 'Warm lead',
        leadStatus: 'Qualified',
        isMerged: true,
        mergedIntoId: primaryBuyer._id,
        isDemo: true,
      });
    }
  }

  const dupJobExists = await SearchJob.findOne({
    organizationId: org._id,
    'filters.productName': 'Singing Bowls (Demo Search)',
  });
  if (!dupJobExists) {
    await SearchJob.create({
      organizationId: org._id,
      userId: adminUser._id,
      productId: singingBowls!._id,
      filters: {
        productName: 'Singing Bowls (Demo Search)',
        country: 'United States',
        state: 'Texas',
        city: 'Houston',
        keywords: ['singing bowls wellness houston'],
        dataSources: ['google_places'],
        maxResults: 10,
      },
      generatedKeywords: ['singing bowls wellness houston'],
      status: 'completed',
      progress: 100,
      totalFound: 8,
      importedCount: 5,
      duplicateCount: 3,
      apiCreditsUsed: 2,
      estimatedCostUsd: 0.064,
      completedAt: new Date(),
    });
  }

  // Add active running campaign & email history (sent, replied, bounced)
  let activeCamp = await Campaign.findOne({
    organizationId: org._id,
    name: 'EU & APAC Home Decor & Lighting Outreach (Demo)',
  });
  if (!activeCamp) {
    activeCamp = await Campaign.create({
      organizationId: org._id,
      createdBy: adminUser._id,
      approvedBy: adminUser._id,
      approvedAt: new Date(),
      name: 'EU & APAC Home Decor & Lighting Outreach (Demo)',
      productId: lamps._id,
      subject: 'Handcrafted Brass & Wooden Lamps for {{companyName}}',
      bodyText: 'Demo outreach message introducing our UL/CE certified lamp collection.',
      bodyHtml: '<p>Demo outreach message introducing our UL/CE certified lamp collection.</p>',
      status: 'running',
      startedAt: new Date(),
      metrics: {
        totalRecipients: 6,
        queued: 2,
        sent: 4,
        failed: 0,
        bounced: 1,
        replied: 2,
        unsubscribed: 0,
      },
      isDemo: true,
    });
  }

  const emailHistCount = await EmailHistory.countDocuments({ organizationId: org._id });
  if (emailHistCount === 0 && createdBuyerDocs.length >= 4) {
    const bAustin = createdBuyerDocs.find((b) => b.buyerCode === 'DEMO-006') || createdBuyerDocs[0];
    const bHarbour = createdBuyerDocs.find((b) => b.buyerCode === 'DEMO-009') || createdBuyerDocs[1];
    const bNordic = createdBuyerDocs.find((b) => b.buyerCode === 'DEMO-007') || createdBuyerDocs[2];
    const bBounced = createdBuyerDocs.find((b) => b.buyerCode === 'DEMO-016') || createdBuyerDocs[3];

    await EmailHistory.create([
      {
        organizationId: org._id,
        buyerId: bAustin._id,
        campaignId: activeCamp._id,
        senderUserId: bdUser._id,
        senderEmail: 'aarav@demo-exporter.example.com',
        recipientEmail: bAustin.email || 'hannah@austin-mindful-demo.example.com',
        subject: `Wholesale Singing Bowls for ${bAustin.companyName}`,
        bodyHtml: '<p>Demo email sent</p>',
        bodyText: 'Demo email sent',
        provider: 'gmail',
        status: 'replied',
        replySnippet: 'Thanks! Please send your wholesale MOQ sheet and DDP Austin rates.',
        sentAt: new Date(Date.now() - 3 * 86400000),
        repliedAt: new Date(Date.now() - 2 * 86400000),
        isDemo: true,
      },
      {
        organizationId: org._id,
        buyerId: bHarbour._id,
        campaignId: activeCamp._id,
        senderUserId: bdUser._id,
        senderEmail: 'aarav@demo-exporter.example.com',
        recipientEmail: bHarbour.email || 'liam@harbouryoga-demo.example.com',
        subject: `Sound Healing Catalogue for ${bHarbour.companyName}`,
        bodyHtml: '<p>Demo email sent</p>',
        bodyText: 'Demo email sent',
        provider: 'gmail',
        status: 'replied',
        replySnippet: 'Interested in samples for our Sydney studio chain.',
        sentAt: new Date(Date.now() - 4 * 86400000),
        repliedAt: new Date(Date.now() - 1 * 86400000),
        isDemo: true,
      },
      {
        organizationId: org._id,
        buyerId: bNordic._id,
        campaignId: activeCamp._id,
        senderUserId: bdUser._id,
        senderEmail: 'aarav@demo-exporter.example.com',
        recipientEmail: bNordic.email || 'soren@nordicaura-demo.example.com',
        subject: `CE-Certified Brass & Wooden Table Lamps`,
        bodyHtml: '<p>Demo email sent</p>',
        bodyText: 'Demo email sent',
        provider: 'gmail',
        status: 'sent',
        sentAt: new Date(Date.now() - 1 * 86400000),
        isDemo: true,
      },
      {
        organizationId: org._id,
        buyerId: bBounced._id,
        campaignId: activeCamp._id,
        senderUserId: bdUser._id,
        senderEmail: 'aarav@demo-exporter.example.com',
        recipientEmail: bBounced.email || 'bounce-test@invalid-demo-host.example',
        subject: `Wholesale Inquiry`,
        bodyHtml: '<p>Demo email bounced</p>',
        bodyText: 'Demo email bounced',
        provider: 'gmail',
        status: 'bounced',
        bounceReason: '550 5.1.1 The email account does not exist (Demo simulation)',
        sentAt: new Date(Date.now() - 2 * 86400000),
        bouncedAt: new Date(Date.now() - 2 * 86400000),
        isDemo: true,
      },
    ]);

    await SuppressionList.updateOne(
      { organizationId: org._id, email: 'bounce-test@invalid-demo-host.example' },
      {
        $setOnInsert: {
          organizationId: org._id,
          email: 'bounce-test@invalid-demo-host.example',
          buyerId: bBounced._id,
          reason: 'hard_bounce',
          notes: 'Demo hard bounce suppression entry',
        },
      },
      { upsert: true }
    );
  }

  // Add sample API usage logs if sparse
  const apiLogCount = await ApiUsageLog.countDocuments({ organizationId: org._id });
  if (apiLogCount < 4) {
    await ApiUsageLog.create([
      {
        organizationId: org._id,
        userId: adminUser._id,
        providerKey: 'gemini',
        operation: 'generate_keywords',
        creditsUsed: 2,
        estimatedCostUsd: 0.004,
        latencyMs: 620,
        status: 'success',
      },
      {
        organizationId: org._id,
        userId: adminUser._id,
        providerKey: 'gemini',
        operation: 'classify_buyer',
        creditsUsed: 5,
        estimatedCostUsd: 0.01,
        latencyMs: 790,
        status: 'success',
      },
      {
        organizationId: org._id,
        userId: researchUser._id,
        providerKey: 'google_places',
        operation: 'buyer_discovery',
        creditsUsed: 4,
        estimatedCostUsd: 0.128,
        latencyMs: 410,
        status: 'success',
      },
      {
        organizationId: org._id,
        userId: researchUser._id,
        providerKey: 'apollo',
        operation: 'buyer_discovery',
        creditsUsed: 6,
        estimatedCostUsd: 0.3,
        latencyMs: 520,
        status: 'success',
      },
    ]);
  }

  await Activity.create([
    {
      organizationId: org._id,
      userId: bdUser._id,
      userName: bdUser.name,
      buyerId: createdBuyerDocs[0]?._id,
      type: 'email_replied',
      title: 'Received reply from Austin Mindful Living Boutique (Demo)',
      description: 'Requested wholesale MOQ & DDP Austin shipping rates',
      isDemo: true,
    },
    {
      organizationId: org._id,
      userId: adminUser._id,
      userName: adminUser.name,
      campaignId: activeCamp._id,
      type: 'campaign_started',
      title: 'Started EU & APAC Home Decor & Lighting Outreach (Demo)',
      description: 'Active multi-country campaign with automatic reply & bounce tracking',
      isDemo: true,
    },
  ]);

  console.log('[SeedExtended] Populated extended demo dataset successfully!');
  await disconnectDatabase();
}

seedExtendedDemo().catch((err) => {
  console.error('[SeedExtended] Error:', err);
  process.exit(1);
});
