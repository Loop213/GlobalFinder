import {
  DEFAULT_SCORING_WEIGHTS,
  LeadPriority,
  ScoringWeights,
} from '@gbf/shared';

export interface ScorableBuyer {
  companyName?: string;
  industry?: string;
  description?: string;
  buyerType?: string;
  website?: string;
  linkedinUrl?: string;
  address?: string;
  city?: string;
  country?: string;
  email?: string;
  emailStatus?: string;
  phone?: string;
  phoneValid?: boolean;
  relevantProducts?: string[];
  relevanceEvidence?: string[];
  aiClassification?: {
    relevanceScore?: number;
    evidence?: string[];
  };
}

export interface ScorableProduct {
  name?: string;
  category?: string;
  keywords?: string[];
  targetBuyerCategories?: string[];
  targetCountries?: string[];
}

export interface LeadScoreResult {
  leadScore: number;
  priority: LeadPriority;
  breakdown: {
    productRelevance: number;
    buyerCategoryMatch: number;
    verifiedContact: number;
    targetCountryMatch: number;
    companyCredibility: number;
    purchasingEvidence: number;
  };
  disclaimer: string;
}

export function priorityFromScore(score: number): LeadPriority {
  if (score >= 80) return 'Hot lead';
  if (score >= 60) return 'Warm lead';
  if (score >= 40) return 'Cold lead';
  return 'Low-priority lead';
}

/**
 * Computes a configurable 0–100 prospect relevance score with transparent breakdown.
 */
export function calculateLeadScore(
  buyer: ScorableBuyer,
  product?: ScorableProduct | null,
  customWeights?: Partial<ScoringWeights>
): LeadScoreResult {
  const weights: ScoringWeights = {
    ...DEFAULT_SCORING_WEIGHTS,
    ...(customWeights || {}),
  };

  const totalMaxWeight =
    weights.productRelevance +
      weights.buyerCategoryMatch +
      weights.verifiedContact +
      weights.targetCountryMatch +
      weights.companyCredibility +
      weights.purchasingEvidence || 100;

  // 1. Product or service relevance
  let productRelevanceRatio = 0;
  if (buyer.aiClassification?.relevanceScore !== undefined) {
    productRelevanceRatio = Math.min(1, Math.max(0, buyer.aiClassification.relevanceScore / 100));
  } else if (product) {
    const haystack = [
      buyer.companyName,
      buyer.industry,
      buyer.description,
      ...(buyer.relevantProducts || []),
      ...(buyer.relevanceEvidence || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const keywords = [...(product.keywords || []), product.name, product.category]
      .filter(Boolean)
      .map((k) => String(k).toLowerCase());

    const matches = keywords.filter((k) => haystack.includes(k));
    if (matches.length >= 2) productRelevanceRatio = 1;
    else if (matches.length === 1) productRelevanceRatio = 0.65;
    else if (buyer.relevantProducts?.length) productRelevanceRatio = 0.4;
  } else if (buyer.relevantProducts?.length) {
    productRelevanceRatio = 0.6;
  }

  // 2. Target buyer category match
  let categoryRatio = 0;
  if (buyer.buyerType && buyer.buyerType !== 'Unknown') {
    if (product?.targetBuyerCategories?.length) {
      const normalizedType = buyer.buyerType.toLowerCase();
      const matched = product.targetBuyerCategories.some(
        (c) =>
          c.toLowerCase() === normalizedType ||
          c.toLowerCase().includes(normalizedType) ||
          normalizedType.includes(c.toLowerCase())
      );
      categoryRatio = matched ? 1 : 0.45;
    } else {
      categoryRatio = 0.7;
    }
  }

  // 3. Verified business contact info
  let contactRatio = 0;
  if (buyer.emailStatus === 'Validated') contactRatio += 0.7;
  else if (buyer.emailStatus === 'Risky' || buyer.emailStatus === 'Catch-all') contactRatio += 0.4;
  else if (buyer.email) contactRatio += 0.25;

  if (buyer.phone && buyer.phoneValid !== false) contactRatio += 0.3;
  contactRatio = Math.min(1, contactRatio);

  // 4. Target country match
  let countryRatio = 0;
  if (buyer.country) {
    if (product?.targetCountries?.length) {
      const matched = product.targetCountries.some(
        (c) => c.toLowerCase() === buyer.country!.toLowerCase()
      );
      countryRatio = matched ? 1 : 0.3;
    } else {
      countryRatio = 0.6;
    }
  }

  // 5. Company credibility evidence (website, linkedin, address, description)
  let credibilitySignals = 0;
  if (buyer.website) credibilitySignals += 0.35;
  if (buyer.linkedinUrl) credibilitySignals += 0.25;
  if (buyer.address || buyer.city) credibilitySignals += 0.2;
  if (buyer.description && buyer.description.length > 20) credibilitySignals += 0.2;
  const credibilityRatio = Math.min(1, credibilitySignals);

  // 6. Purchasing or business activity evidence
  let evidenceCount = (buyer.relevanceEvidence || []).length;
  if (buyer.aiClassification?.evidence?.length) {
    evidenceCount = Math.max(evidenceCount, buyer.aiClassification.evidence.length);
  }
  const purchasingRatio = evidenceCount >= 2 ? 1 : evidenceCount === 1 ? 0.6 : 0;

  const scale = 100 / totalMaxWeight;
  const breakdown = {
    productRelevance: Math.round(weights.productRelevance * productRelevanceRatio * scale),
    buyerCategoryMatch: Math.round(weights.buyerCategoryMatch * categoryRatio * scale),
    verifiedContact: Math.round(weights.verifiedContact * contactRatio * scale),
    targetCountryMatch: Math.round(weights.targetCountryMatch * countryRatio * scale),
    companyCredibility: Math.round(weights.companyCredibility * credibilityRatio * scale),
    purchasingEvidence: Math.round(weights.purchasingEvidence * purchasingRatio * scale),
  };

  const leadScore = Math.min(
    100,
    breakdown.productRelevance +
      breakdown.buyerCategoryMatch +
      breakdown.verifiedContact +
      breakdown.targetCountryMatch +
      breakdown.companyCredibility +
      breakdown.purchasingEvidence
  );

  return {
    leadScore,
    priority: priorityFromScore(leadScore),
    breakdown,
    disclaimer:
      'Score reflects prospect relevance and available business evidence, not guaranteed purchasing intent.',
  };
}
