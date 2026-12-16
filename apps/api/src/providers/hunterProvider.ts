import { fetchWithRetry } from './baseProvider';
import {
  BuyerDiscoveryProvider,
  DiscoveredBuyerCandidate,
  DiscoverySearchQuery,
} from './types';

interface HunterDiscoverResponse {
  data?: {
    domain?: string;
    organization?: string;
    country?: string;
    state?: string;
    city?: string;
    industry?: string;
    emails?: {
      value?: string;
      first_name?: string;
      last_name?: string;
      position?: string;
      linkedin?: string;
    }[];
  };
}

export const hunterProvider: BuyerDiscoveryProvider = {
  key: 'hunter',
  displayName: 'Hunter.io Domain Search API',
  defaultCostPerCreditUsd: 0.04,

  async search(query: DiscoverySearchQuery, credentials) {
    const apiKey = credentials.apiKey;
    if (!apiKey) throw new Error('Hunter API key missing');

    // Hunter domain-search works when keywords contain a domain, or via company name lookup
    const domainKeyword = query.keywords.find((k) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(k.trim()));
    const param = domainKeyword
      ? `domain=${encodeURIComponent(domainKeyword.trim())}`
      : `company=${encodeURIComponent(query.keywords[0] || query.productName || '')}`;

    const url = `https://api.hunter.io/v2/domain-search?${param}&limit=${Math.min(10, query.maxResults)}&api_key=${encodeURIComponent(apiKey)}`;
    const resp = await fetchWithRetry(url, { method: 'GET' });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Hunter HTTP ${resp.status}: ${errText.slice(0, 150)}`);
    }

    const body = (await resp.json()) as HunterDiscoverResponse;
    const org = body.data;
    if (!org || !org.emails?.length) {
      return { candidates: [], creditsUsed: 1 };
    }

    const candidates: DiscoveredBuyerCandidate[] = org.emails.map((e) => ({
      provider: 'hunter',
      providerExternalId: `${org.domain}:${e.value}`,
      companyName: org.organization || org.domain || 'Unknown Organization',
      contactName: [e.first_name, e.last_name].filter(Boolean).join(' ') || undefined,
      designation: e.position,
      email: e.value,
      website: org.domain ? `https://${org.domain}` : undefined,
      country: org.country || query.country,
      state: org.state || query.state,
      city: org.city || query.city,
      industry: org.industry || query.industry,
      buyerCategory: query.buyerCategory,
      linkedinUrl: e.linkedin,
      sourceUrl: org.domain ? `https://${org.domain}` : undefined,
      relevanceEvidence: [`Discovered public business domain contact via Hunter (${org.domain})`],
    }));

    return {
      candidates: candidates.slice(0, query.maxResults),
      creditsUsed: 1,
    };
  },
};
