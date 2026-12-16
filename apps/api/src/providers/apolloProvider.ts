import { fetchWithRetry } from './baseProvider';
import {
  BuyerDiscoveryProvider,
  DiscoveredBuyerCandidate,
  DiscoverySearchQuery,
} from './types';

interface ApolloSearchResponse {
  people?: {
    id?: string;
    name?: string;
    title?: string;
    email?: string;
    linkedin_url?: string;
    organization?: {
      id?: string;
      name?: string;
      website_url?: string;
      primary_phone?: { number?: string };
      industry?: string;
      country?: string;
      state?: string;
      city?: string;
      short_description?: string;
    };
  }[];
}

export const apolloProvider: BuyerDiscoveryProvider = {
  key: 'apollo',
  displayName: 'Apollo.io API',
  defaultCostPerCreditUsd: 0.05,

  async search(query: DiscoverySearchQuery, credentials) {
    const apiKey = credentials.apiKey;
    if (!apiKey) throw new Error('Apollo API key missing');

    const resp = await fetchWithRetry('https://api.apollo.io/api/v1/mixed_people/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': apiKey,
      },
      body: JSON.stringify({
        q_keywords: query.keywords.join(' ') || query.productName,
        person_titles: query.contactDesignation ? [query.contactDesignation] : undefined,
        person_locations: [
          [query.city, query.state, query.country].filter(Boolean).join(', '),
        ].filter(Boolean),
        page: 1,
        per_page: Math.min(25, query.maxResults),
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Apollo HTTP ${resp.status}: ${errText.slice(0, 150)}`);
    }

    const data = (await resp.json()) as ApolloSearchResponse;
    const candidates: DiscoveredBuyerCandidate[] = (data.people || []).map((p) => ({
      provider: 'apollo',
      providerExternalId: p.id || p.organization?.id,
      companyName: p.organization?.name || 'Unknown Company',
      contactName: p.name,
      designation: p.title,
      email: p.email && !p.email.includes('email_not_unlocked') ? p.email : undefined,
      phone: p.organization?.primary_phone?.number,
      website: p.organization?.website_url,
      country: p.organization?.country || query.country,
      state: p.organization?.state || query.state,
      city: p.organization?.city || query.city,
      industry: p.organization?.industry || query.industry,
      buyerCategory: query.buyerCategory,
      description: p.organization?.short_description,
      linkedinUrl: p.linkedin_url,
      sourceUrl: p.organization?.website_url || p.linkedin_url,
      relevanceEvidence: [
        ...(p.title ? [`Contact role: ${p.title}`] : []),
        ...(p.organization?.short_description ? [p.organization.short_description.slice(0, 180)] : []),
      ],
    }));

    return {
      candidates: candidates.slice(0, query.maxResults),
      creditsUsed: Math.max(1, candidates.length),
    };
  },
};
