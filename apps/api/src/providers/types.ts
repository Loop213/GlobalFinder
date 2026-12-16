export interface DiscoverySearchQuery {
  keywords: string[];
  productName?: string;
  country?: string;
  state?: string;
  city?: string;
  postalCode?: string;
  industry?: string;
  companySize?: string;
  buyerCategory?: string;
  contactDesignation?: string;
  maxResults: number;
}

export interface DiscoveredBuyerCandidate {
  provider: string;
  providerExternalId?: string;
  companyName: string;
  contactName?: string;
  designation?: string;
  email?: string;
  phone?: string;
  website?: string;
  country?: string;
  state?: string;
  city?: string;
  address?: string;
  postalCode?: string;
  industry?: string;
  buyerCategory?: string;
  description?: string;
  linkedinUrl?: string;
  sourceUrl?: string;
  relevanceEvidence: string[];
}

export interface ProviderExecutionResult {
  provider: string;
  status: 'ok' | 'not_configured' | 'quota_exceeded' | 'rate_limited' | 'error';
  message?: string;
  candidates: DiscoveredBuyerCandidate[];
  creditsUsed: number;
  estimatedCostUsd: number;
  cached: boolean;
}

export interface BuyerDiscoveryProvider {
  readonly key: 'google_places' | 'google_cse' | 'apollo' | 'hunter' | 'gemini_search';
  readonly displayName: string;
  readonly defaultCostPerCreditUsd: number;
  search(
    query: DiscoverySearchQuery,
    credentials: { apiKey?: string; secondarySecret?: string }
  ): Promise<{
    candidates: DiscoveredBuyerCandidate[];
    creditsUsed: number;
    cached?: boolean;
  }>;
}
