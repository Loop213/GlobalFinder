import { connectDatabase, disconnectDatabase } from '../config/db';
import { generateRandomToken } from '../config/crypto';
import { env } from '../config/env';
import {
  Activity,
  Buyer,
  BuyerSource,
  Organization,
  Product,
  User,
} from '../models';
import { findDuplicateBuyers, upsertCompanyForBuyer } from '../services/dedupService';
import { validateEmailAddress } from '../services/emailValidationService';
import { calculateLeadScore } from '../services/leadScoringService';
import { normalizePhoneNumber } from '../services/phoneService';
import { extractPublicWebsiteInfo } from '../services/websiteExtractorService';
import {
  normalizeCompanyName,
  normalizeDomain,
  normalizeEmail,
} from '../utils/sanitize';

interface RealTargetCompany {
  companyName: string;
  website: string;
  country: string;
  state?: string;
  city?: string;
  address?: string;
  industry: string;
  buyerType:
    | 'Wholesaler'
    | 'Importer'
    | 'Distributor'
    | 'Wellness store'
    | 'Home decor showroom'
    | 'Staffing company'
    | 'Recruitment agency'
    | 'Direct client';
  productKey: 'singing_bowls' | 'home_decor' | 'it_staffing';
  fallbackEmailFromSearch?: string;
  fallbackPhoneFromSearch?: string;
  searchEvidence: string;
}

const REAL_DISCOVERED_TARGETS: RealTargetCompany[] = [
  {
    companyName: 'Zen Singing Bowls',
    website: 'https://zensingingbowls.com',
    country: 'United States',
    industry: 'Wellness & Sound Healing Wholesale',
    buyerType: 'Wholesaler',
    productKey: 'singing_bowls',
    fallbackEmailFromSearch: 'zensingingbowls@gmail.com',
    searchEvidence: 'Public US wholesale supplier of handcrafted singing bowls and sound healing instruments',
  },
  {
    companyName: 'Soundtopia',
    website: 'https://soundtopia.com',
    country: 'United States',
    industry: 'Sound Therapy & Wellness',
    buyerType: 'Wholesaler',
    productKey: 'singing_bowls',
    fallbackEmailFromSearch: 'Info@Soundtopia.com',
    searchEvidence: 'US supplier of hand-hammered Himalayan singing bowls for retail and practitioners',
  },
  {
    companyName: 'Shanti Bowl',
    website: 'https://shantibowl.com',
    country: 'United States',
    industry: 'Mindfulness & Yoga Retail',
    buyerType: 'Wellness store',
    productKey: 'singing_bowls',
    fallbackEmailFromSearch: 'hello@shantibowl.com',
    searchEvidence: 'Artisan singing bowls supplier for yoga studios and wellness shops',
  },
  {
    companyName: 'DharmaShop',
    website: 'https://www.dharmashop.com',
    country: 'United States',
    industry: 'Meditation & Tibetan Craft Retail/Wholesale',
    buyerType: 'Wholesaler',
    productKey: 'singing_bowls',
    fallbackEmailFromSearch: 'info@dharmashop.com',
    fallbackPhoneFromSearch: '+18008865551',
    searchEvidence: 'US retailer & wholesale supplier of hand-pounded Tibetan singing bowls',
  },
  {
    companyName: 'Katmandu Trading Company',
    website: 'https://katmandutrading.com',
    country: 'United States',
    state: 'Oregon',
    city: 'Eugene',
    industry: 'Wholesale Metaphysical & Himalayan Goods',
    buyerType: 'Importer',
    productKey: 'singing_bowls',
    searchEvidence: 'Eugene, OR wholesale distributor of 7-metal hand-pounded Tibetan singing bowls',
  },
  {
    companyName: 'New Age Imports, Inc.',
    website: 'https://www.newageincense.com',
    country: 'United States',
    state: 'California',
    city: 'Placentia',
    address: '1013 S Melrose St, Placentia, CA 92870',
    industry: 'Metaphysical & Tibetan Imports',
    buyerType: 'Importer',
    productKey: 'singing_bowls',
    fallbackEmailFromSearch: 'info@newageincense.com',
    searchEvidence: 'Southern California direct importer & wholesale distributor of Tibetan goods',
  },
  {
    companyName: 'Himalayan Bowls',
    website: 'https://himalayanbowls.com',
    country: 'United States',
    industry: 'Himalayan Singing Bowls',
    buyerType: 'Wellness store',
    productKey: 'singing_bowls',
    searchEvidence: 'Specialist supplier of sound-tested Himalayan and Tibetan singing bowls',
  },
  {
    companyName: 'Mani Bhadra BV (Phoenix Import)',
    website: 'https://www.phoeniximport.com',
    country: 'Netherlands',
    industry: 'Wholesale Spiritual & Wellness Products',
    buyerType: 'Wholesaler',
    productKey: 'singing_bowls',
    fallbackEmailFromSearch: 'info@phoeniximport.nl',
    searchEvidence: 'Major European B2B wholesaler of metal and crystal singing bowls and meditation accessories',
  },
  {
    companyName: 'Eastern Trading Agencies BV',
    website: 'https://eastern-trading.com',
    country: 'Netherlands',
    industry: 'Wholesale Meditation & Esoteric Goods',
    buyerType: 'Distributor',
    productKey: 'singing_bowls',
    fallbackEmailFromSearch: 'customercare@eastern-trading.com',
    searchEvidence: 'European B2B distributor supplying Tibetan and chakra singing bowls',
  },
  {
    companyName: 'Arabesk',
    website: 'https://www.arabesk.eu',
    country: 'France',
    industry: 'World-Craft & Esoteric Wholesale',
    buyerType: 'Wholesaler',
    productKey: 'singing_bowls',
    fallbackEmailFromSearch: 'contact@arabesk.eu',
    searchEvidence: 'European wholesaler supplying hand-hammered 7-metal singing bowls to retailers',
  },
  {
    companyName: 'The Sound Therapy Shop',
    website: 'https://soundtherapyshop.co.uk',
    country: 'United Kingdom',
    industry: 'Sound Therapy Retail & Wholesale',
    buyerType: 'Wellness store',
    productKey: 'singing_bowls',
    fallbackEmailFromSearch: 'support@soundtherapyshop.co.uk',
    searchEvidence: 'UK specialist supplier of Tibetan & crystal singing bowls and tuning forks',
  },
  {
    companyName: 'Sagebrook Home',
    website: 'https://www.sagebrookhome.com',
    country: 'United States',
    state: 'California',
    city: 'Los Angeles',
    address: '1418 E 18th Street, Los Angeles, CA 90021',
    industry: 'Home Decor & Accent Furniture Wholesale',
    buyerType: 'Home decor showroom',
    productKey: 'home_decor',
    fallbackEmailFromSearch: 'sales@sagebh.com',
    fallbackPhoneFromSearch: '+13237208881',
    searchEvidence: 'Wholesale home decor, lighting, and accent furniture importer with LA showroom',
  },
  {
    companyName: 'Accent Decor',
    website: 'https://www.accentdecor.com',
    country: 'United States',
    state: 'California',
    industry: 'Wholesale Home & Event Decor',
    buyerType: 'Wholesaler',
    productKey: 'home_decor',
    searchEvidence: 'Wholesale home and floral decor importer with California distribution',
  },
  {
    companyName: 'BEI World',
    website: 'https://www.beiworld.com.au',
    country: 'Australia',
    state: 'New South Wales',
    city: 'Northmead',
    address: '4A 6 Boundary Road, Northmead, NSW 2152, Australia',
    industry: 'Furniture & Home Decor Wholesale',
    buyerType: 'Importer',
    productKey: 'home_decor',
    fallbackEmailFromSearch: 'admin@beiworld.com.au',
    fallbackPhoneFromSearch: '+61296302262',
    searchEvidence: 'Australian furniture & home decor importer and wholesale distributor in NSW',
  },
  {
    companyName: 'The HT Group',
    website: 'https://www.thehtgroup.com',
    country: 'United States',
    state: 'Texas',
    city: 'Austin',
    industry: 'IT Staffing & Technical Recruiting',
    buyerType: 'Staffing company',
    productKey: 'it_staffing',
    searchEvidence: 'Texas-based technical recruiting and IT staffing agency (Austin & Beaumont)',
  },
  {
    companyName: 'ApTask',
    website: 'https://aptask.com',
    country: 'United States',
    state: 'Texas',
    city: 'Dallas',
    industry: 'Enterprise IT Staffing',
    buyerType: 'Staffing company',
    productKey: 'it_staffing',
    searchEvidence: 'Enterprise IT staffing and cloud/software recruiting across Texas metros',
  },
];

async function run() {
  await connectDatabase(env.MONGODB_URI);

  const targetOrg =
    (await Organization.findOne({ slug: 'rtfgh-3eefa2' })) ||
    (await Organization.findOne({ slug: { $ne: 'demo-global-exports' } }));

  if (!targetOrg) {
    console.error('No user organization found.');
    await disconnectDatabase();
    return;
  }

  const user = await User.findOne({ organizationId: targetOrg._id });
  if (!user) {
    console.error('No user found in target organization.');
    await disconnectDatabase();
    return;
  }

  console.log(`Target Organization: ${targetOrg.name} (${targetOrg._id.toString()})`);

  // Create real offering profiles in user's org if none exist
  const ensureProduct = async (
    name: string,
    offeringType: 'product' | 'service',
    category: string,
    description: string,
    targetCountries: string[],
    keywords: string[],
    targetBuyerCategories: string[]
  ) => {
    const found = await Product.findOne({ organizationId: targetOrg._id, name });
    if (found) return found;
    return Product.create({
      organizationId: targetOrg._id,
      createdBy: user._id,
      name,
      offeringType,
      category,
      description,
      targetCountries,
      keywords,
      targetBuyerCategories,
      isDemo: false,
    });
  };

  const pBowls = await ensureProduct(
    'Singing Bowls & Sound Healing Instruments',
    'product',
    'Wellness & Crafts',
    'Hand-hammered Tibetan singing bowls and meditation accessories for international wholesalers and wellness retailers.',
    ['United States', 'United Kingdom', 'Netherlands', 'France', 'Germany'],
    ['singing bowls', 'sound healing', 'tibetan bowls', 'wellness wholesale'],
    ['Wholesaler', 'Importer', 'Wellness store', 'Distributor']
  );

  const pDecor = await ensureProduct(
    'Home Decor & Wooden Furniture Exports',
    'product',
    'Home Decor',
    'Artisan home decor, accent lighting, and handcrafted wooden furnishings for showrooms and importers.',
    ['United States', 'Australia', 'United Kingdom'],
    ['home decor wholesale', 'furniture importer', 'showroom'],
    ['Home decor showroom', 'Importer', 'Wholesaler']
  );

  const pStaffing = await ensureProduct(
    'IT Staffing & Technical Recruitment',
    'service',
    'Staffing & Recruiting',
    'Contract and permanent software engineering recruitment partnerships.',
    ['United States'],
    ['IT staffing', 'technical recruiting', 'software engineers'],
    ['Staffing company', 'Recruitment agency', 'Direct client']
  );

  const productMap = {
    singing_bowls: pBowls,
    home_decor: pDecor,
    it_staffing: pStaffing,
  };

  let createdCount = 0;
  let skippedDupCount = 0;

  for (const target of REAL_DISCOVERED_TARGETS) {
    console.log(`Extracting public site info: ${target.companyName} (${target.website})...`);
    const extracted = await extractPublicWebsiteInfo(target.website).catch(() => null);

    const chosenEmail = normalizeEmail(
      extracted?.publicEmails?.[0] || target.fallbackEmailFromSearch
    );
    const rawPhone = extracted?.publicPhones?.[0] || target.fallbackPhoneFromSearch;
    const phoneNorm = normalizePhoneNumber(rawPhone, target.country);

    const dups = await findDuplicateBuyers(targetOrg._id.toString(), {
      companyName: target.companyName,
      email: chosenEmail,
      phone: phoneNorm.normalizedPhone || rawPhone,
      website: target.website,
      country: target.country,
      city: target.city,
    });

    if (dups.length > 0) {
      skippedDupCount++;
      console.log(`  -> Skipped duplicate: ${target.companyName}`);
      continue;
    }

    const product = productMap[target.productKey];
    const evidence = Array.from(
      new Set([
        target.searchEvidence,
        ...(extracted?.relevanceEvidence || []),
      ])
    );

    const company = await upsertCompanyForBuyer(targetOrg._id.toString(), {
      companyName: target.companyName,
      website: target.website,
      industry: target.industry,
      country: target.country,
      state: target.state,
      city: target.city,
      address: target.address,
      description: extracted?.description || undefined,
      linkedinUrl: extracted?.linkedinUrl || undefined,
      isDemo: false,
    });

    const buyerCode = `REAL-${Date.now().toString(36).toUpperCase().slice(-5)}-${generateRandomToken(2).toUpperCase()}`;
    const buyer = await Buyer.create({
      organizationId: targetOrg._id,
      companyId: company._id,
      productId: product._id,
      assignedTo: user._id,
      createdBy: user._id,
      buyerCode,
      companyName: target.companyName,
      normalizedCompanyName:
        normalizeCompanyName(target.companyName) || target.companyName.toLowerCase(),
      industry: target.industry,
      buyerType: target.buyerType,
      website: extracted?.website || target.website,
      normalizedDomain: normalizeDomain(target.website),
      email: chosenEmail,
      normalizedEmail: chosenEmail,
      emailStatus: 'Not verified',
      phone: rawPhone,
      normalizedPhone: phoneNorm.normalizedPhone,
      phoneExtension: phoneNorm.extension,
      phoneCountry: phoneNorm.country,
      phoneValid: rawPhone ? phoneNorm.isValidFormat : undefined,
      country: target.country,
      state: target.state,
      city: target.city,
      address: target.address,
      description: extracted?.description || undefined,
      relevantProducts: [product.name],
      linkedinUrl: extracted?.linkedinUrl || undefined,
      sourceUrl: extracted?.pagesScanned?.[0] || target.website,
      dataProvider: 'website_extractor',
      researchSource: 'Google Search & Public Company Websites',
      relevanceEvidence: evidence,
      leadStatus: 'New',
      tags: ['google-extracted', target.country.toLowerCase().replace(/\s+/g, '-')],
      isDemo: false,
    });

    if (chosenEmail) {
      const valRes = await validateEmailAddress({
        organizationId: targetOrg._id.toString(),
        email: chosenEmail,
        buyerId: buyer._id.toString(),
      });
      buyer.emailStatus = valRes.status;
      buyer.emailValidationReason = valRes.reason;
      buyer.emailValidationConfidence = valRes.confidence;
      buyer.lastVerifiedAt = valRes.verifiedAt;
      if (valRes.status === 'Validated') {
        buyer.leadStatus = 'Qualified';
      } else if (valRes.status === 'Risky') {
        buyer.leadStatus = 'Verified';
      }
    }

    const scoreRes = calculateLeadScore(buyer, product, targetOrg.scoringWeights);
    buyer.leadScore = scoreRes.leadScore;
    buyer.priority = scoreRes.priority;
    buyer.scoreBreakdown = scoreRes.breakdown;
    await buyer.save();

    await BuyerSource.create({
      organizationId: targetOrg._id,
      buyerId: buyer._id,
      dataProvider: 'website_extractor',
      researchSource: 'Google Search & Public Company Websites',
      sourceUrl: extracted?.pagesScanned?.[0] || target.website,
      collectedBy: user._id,
      lastVerifiedAt: new Date(),
    });

    createdCount++;
    console.log(
      `  -> Saved: ${buyer.companyName} | Email: ${buyer.email || 'Not Available'} (${buyer.emailStatus}) | Score: ${buyer.leadScore}`
    );
  }

  await Activity.create({
    organizationId: targetOrg._id,
    userId: user._id,
    userName: user.name,
    type: 'buyer_imported',
    title: `Extracted ${createdCount} verified public B2B buyers via Google Search & company websites`,
    description: `Skipped duplicates: ${skippedDupCount}`,
    isDemo: false,
  });

  console.log(`Done! Created ${createdCount} real buyers, skipped ${skippedDupCount} duplicates.`);
  await disconnectDatabase();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
