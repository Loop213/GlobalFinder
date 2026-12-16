import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { env } from '../config/env';
import {
  Activity,
  Buyer,
  BuyerSource,
  Campaign,
  Company,
  EmailTemplate,
  Organization,
  Product,
  Subscription,
  User,
} from '../models';
import { ensureSystemRoles } from '../services/authService';
import { calculateLeadScore } from '../services/leadScoringService';
import { normalizeCompanyName, normalizeDomain } from '../utils/sanitize';

export async function runSeed() {
  await connectDatabase(env.MONGODB_URI);
  await ensureSystemRoles();

  const existingOrg = await Organization.findOne({ slug: 'demo-global-exports' });
  if (existingOrg) {
    console.log('[Seed] Demo organization already exists.');
    await disconnectDatabase();
    return;
  }

  const org = await Organization.create({
    name: 'Himalayan & Tech Global Exports (Demo Org)',
    slug: 'demo-global-exports',
    industry: 'Export & International Staffing',
    website: 'https://demo-exporter.example.com',
    country: 'India',
    address: '100 Export Trade Tower, New Delhi 110001',
    demoModeEnabled: true,
    senderCompanyDetails: {
      legalName: 'Himalayan & Tech Global Exports Pvt. Ltd.',
      senderName: 'Vivek Kumar',
      senderTitle: 'Founder & Head of International Business Development',
      physicalAddress: '100 Export Trade Tower, New Delhi 110001',
      optOutFooter:
        'Demo Compliance Notice: If you wish to opt out of future B2B messages, click unsubscribe below.',
    },
  });

  await Subscription.create({
    organizationId: org._id,
    plan: 'enterprise',
    status: 'active',
  });

  const passwordHash = await bcrypt.hash('DemoPass123!', 10);
  const adminUser = await User.create({
    organizationId: org._id,
    name: 'Vivek Kumar',
    email: 'vivek2103.singh@gmail.com',
    passwordHash,
    role: 'org_admin',
    jobTitle: 'Founder & International Business Development',
    phone: '+91 9973545985 (WhatsApp & Call)',
    timezone: 'Asia/Kolkata',
    emailVerified: true,
  });

  const bdUser = await User.create({
    organizationId: org._id,
    name: 'Maya Patel (BD Manager)',
    email: 'bd@demo-buyerfinder.example.com',
    passwordHash,
    role: 'bd_manager',
    emailVerified: true,
  });

  await User.create({
    organizationId: org._id,
    name: 'Liam Chen (Research Exec)',
    email: 'research@demo-buyerfinder.example.com',
    passwordHash,
    role: 'research_exec',
    emailVerified: true,
  });

  const singingBowls = await Product.create({
    organizationId: org._id,
    createdBy: adminUser._id,
    name: 'Hand-Hammered Tibetan Singing Bowls',
    offeringType: 'product',
    category: 'Home Decor & Wellness',
    subcategory: 'Sound Healing Instruments',
    description:
      'Artisan 7-metal hand-hammered singing bowls crafted for wellness studios, yoga centers, and holistic retail wholesalers.',
    priceRange: '$18 - $85 USD / unit',
    minimumOrderQuantity: 50,
    manufacturingCountry: 'India',
    targetCountries: ['United States', 'United Kingdom', 'Germany', 'Australia', 'Canada'],
    keywords: ['singing bowls', 'sound healing', 'yoga props wholesale', 'meditation wellness store'],
    targetBuyerCategories: ['Wellness store', 'Wholesaler', 'Importer', 'Home decor showroom'],
    hsCode: '8306.10',
    uniqueSellingPoints: [
      'Authentic 7-metal bronze alloy with resonant tuning certification',
      'Private-label cushion and striker packaging for retail chains',
      'FOB & DDP air/sea shipping with 14-day production turnaround',
    ],
    businessWebsite: 'https://demo-exporter.example.com/singing-bowls',
    isDemo: true,
  });

  const itStaffing = await Product.create({
    organizationId: org._id,
    createdBy: adminUser._id,
    name: 'US IT Contract & Permanent Staffing',
    offeringType: 'service',
    category: 'Staffing & Recruitment',
    subcategory: 'IT & Engineering Talent',
    description:
      'Dedicated full-stack, cloud, and AI engineering recruitment and W2/C2C contract staffing for North American technology companies.',
    priceRange: '18% - 22% placement / $55-$95/hr C2C',
    manufacturingCountry: 'United States',
    targetCountries: ['United States', 'Canada', 'United Kingdom'],
    keywords: ['IT staffing', 'talent acquisition', 'contract software engineers', 'US tech recruiting'],
    targetBuyerCategories: ['Direct client', 'Staffing company', 'Managed service provider'],
    uniqueSellingPoints: [
      '48-hour pre-vetted engineering shortlists with live coding assessments',
      'US time-zone aligned recruiters and E-Verify / compliance ready',
      '90-day replacement guarantee on permanent placements',
    ],
    businessWebsite: 'https://demo-exporter.example.com/it-staffing',
    isDemo: true,
  });

  const demoBuyersInput = [
    {
      companyName: 'Lotus Sound & Wellness Supply Co. (Demo)',
      contactName: 'Elena Vance',
      designation: 'Purchasing Director',
      buyerType: 'Wellness store' as const,
      email: 'elena.vance@lotus-wellness-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+17135550141',
      website: 'https://lotus-wellness-demo.example.com',
      country: 'United States',
      state: 'Texas',
      city: 'Houston',
      industry: 'Health & Wellness Retail',
      product: singingBowls,
      leadStatus: 'Qualified' as const,
      evidence: ['Public wholesale inquiry page listing meditation & sound therapy instruments'],
    },
    {
      companyName: 'Bavaria Holistic Home & Decor GmbH (Demo)',
      contactName: 'Lukas Weber',
      designation: 'Import Buyer',
      buyerType: 'Importer' as const,
      email: 'procurement@bavaria-decor-demo.example.com',
      emailStatus: 'Risky' as const,
      phone: '+49895550188',
      website: 'https://bavaria-decor-demo.example.com',
      country: 'Germany',
      state: 'Bavaria',
      city: 'Munich',
      industry: 'Home Decor Wholesale',
      product: singingBowls,
      leadStatus: 'Contacted' as const,
      evidence: ['Showroom catalog features handcrafted Asian home accents and brassware'],
    },
    {
      companyName: 'Pacific Cloud Systems Inc. (Demo)',
      contactName: 'Marcus Holloway',
      designation: 'Talent Acquisition Manager',
      buyerType: 'Direct client' as const,
      email: 'marcus.h@pacific-cloud-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+14155550199',
      website: 'https://pacific-cloud-demo.example.com',
      country: 'United States',
      state: 'California',
      city: 'San Francisco',
      industry: 'Enterprise Software',
      product: itStaffing,
      leadStatus: 'Interested' as const,
      evidence: ['Public careers page lists 14 open Senior TypeScript and DevOps roles'],
    },
    {
      companyName: 'Thames Artisan Wholesale Ltd (Demo)',
      contactName: 'Claire Bennett',
      designation: 'Category Manager',
      buyerType: 'Wholesaler' as const,
      email: 'claire@thames-artisan-demo.example.com',
      emailStatus: 'Validated' as const,
      phone: '+442079460112',
      website: 'https://thames-artisan-demo.example.com',
      country: 'United Kingdom',
      state: 'England',
      city: 'London',
      industry: 'Giftware & Artisan Goods',
      product: singingBowls,
      leadStatus: 'Converted' as const,
      evidence: ['Confirmed distributor supplying 45 independent wellness boutiques across UK'],
    },
    {
      companyName: 'Maple Tech Staffing Partners (Demo)',
      contactName: 'Sophie Tremblay',
      designation: 'VP Vendor Management',
      buyerType: 'Managed service provider' as const,
      email: 'invalid-mailbox@nonexistent-demo-domain.example',
      emailStatus: 'Invalid' as const,
      phone: '+14165550134',
      website: 'https://maple-msp-demo.example.com',
      country: 'Canada',
      state: 'Ontario',
      city: 'Toronto',
      industry: 'IT Staffing & MSP',
      product: itStaffing,
      leadStatus: 'Needs Verification' as const,
      evidence: ['Operates contingent IT staffing program for Canadian fintech enterprises'],
    },
  ];

  const createdBuyers = [];
  for (let i = 0; i < demoBuyersInput.length; i++) {
    const item = demoBuyersInput[i];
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
        email: item.email,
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

    const buyer = await Buyer.create({
      organizationId: org._id,
      companyId: company._id,
      productId: item.product._id,
      assignedTo: bdUser._id,
      createdBy: adminUser._id,
      buyerCode: `DEMO-00${i + 1}`,
      companyName: item.companyName,
      normalizedCompanyName: normalizeCompanyName(item.companyName),
      contactName: item.contactName,
      designation: item.designation,
      industry: item.industry,
      buyerType: item.buyerType,
      website: item.website,
      normalizedDomain: normalizeDomain(item.website),
      email: item.email,
      normalizedEmail: item.email.toLowerCase(),
      emailStatus: item.emailStatus,
      emailValidationReason:
        item.emailStatus === 'Validated'
          ? 'Demo validated record'
          : item.emailStatus === 'Invalid'
            ? 'Demo invalid record for testing suppression'
            : 'Demo role-based email',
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
    });

    await BuyerSource.create({
      organizationId: org._id,
      buyerId: buyer._id,
      dataProvider: 'manual',
      researchSource: 'Demo Dataset (Fictional)',
      sourceUrl: item.website,
      collectedBy: adminUser._id,
    });

    createdBuyers.push(buyer);
  }

  await EmailTemplate.create([
    {
      organizationId: org._id,
      createdBy: adminUser._id,
      name: 'Wholesale Product Introduction (Demo)',
      templateType: 'Wholesale business inquiry',
      language: 'English',
      tone: 'professional',
      length: 'medium',
      subject: 'Wholesale Partnership: {{productName}} for {{companyName}}',
      bodyText:
        'Hello {{contactName}},\n\nWe noticed {{companyName}} serves customers in {{country}} and wanted to introduce our {{productName}} wholesale program.\n\nWould you like us to share our latest wholesale catalogue and MOQ pricing?\n\nBest regards,\nVivek Kumar\nWhatsApp & Call: +91 9973545985',
      bodyHtml:
        '<p>Hello {{contactName}},</p><p>We noticed {{companyName}} serves customers in {{country}} and wanted to introduce our {{productName}} wholesale program.</p><p>Would you like us to share our latest wholesale catalogue and MOQ pricing?</p>',
      variables: ['contactName', 'companyName', 'country', 'productName'],
      isDefault: true,
    },
    {
      organizationId: org._id,
      createdBy: adminUser._id,
      name: 'IT Staffing & Talent Partnership (Demo)',
      templateType: 'Recruitment service introduction',
      language: 'English',
      tone: 'consultative',
      length: 'short',
      subject: 'Pre-vetted Engineering Talent Support for {{companyName}}',
      bodyText:
        'Hi {{contactName}},\n\nI saw {{companyName}} is growing its engineering team. Our IT staffing team delivers pre-vetted full-stack and cloud engineers within 48 hours.\n\nOpen to a brief 10-minute intro call this week?',
      bodyHtml:
        '<p>Hi {{contactName}},</p><p>I saw {{companyName}} is growing its engineering team. Our IT staffing team delivers pre-vetted full-stack and cloud engineers within 48 hours.</p><p>Open to a brief 10-minute intro call this week?</p>',
      variables: ['contactName', 'companyName'],
      isDefault: false,
    },
  ]);

  await Campaign.create({
    organizationId: org._id,
    createdBy: adminUser._id,
    approvedBy: adminUser._id,
    approvedAt: new Date(),
    name: 'Q4 US Wellness Stores Outreach (Demo)',
    productId: singingBowls._id,
    subject: 'Hand-Hammered Singing Bowls Wholesale Catalogue',
    bodyText: 'Demo campaign body',
    bodyHtml: '<p>Demo campaign body</p>',
    status: 'completed',
    metrics: {
      totalRecipients: 3,
      queued: 0,
      sent: 3,
      failed: 0,
      bounced: 0,
      replied: 1,
      unsubscribed: 0,
    },
    isDemo: true,
  });

  await Activity.create({
    organizationId: org._id,
    userId: adminUser._id,
    userName: adminUser.name,
    buyerId: createdBuyers[0]._id,
    type: 'buyer_imported',
    title: 'Seeded explicit fictional Demo Dataset (5 demo buyers)',
    description: 'Demo records are tagged isDemo=true and never represent real international buyers.',
    isDemo: true,
  });

  console.log('[Seed] Completed! Demo login: vivek2103.singh@gmail.com / DemoPass123!');
  await disconnectDatabase();
}

if (require.main === module) {
  runSeed().catch((err) => {
    console.error('[Seed] Error:', err);
    process.exit(1);
  });
}
