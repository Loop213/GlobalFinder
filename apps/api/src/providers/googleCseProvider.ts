import { fetchWithRetry } from './baseProvider';
import {
  BuyerDiscoveryProvider,
  DiscoveredBuyerCandidate,
  DiscoverySearchQuery,
} from './types';

interface CseResponse {
  items?: {
    title?: string;
    link?: string;
    displayLink?: string;
    snippet?: string;
  }[];
}

export const googleCseProvider: BuyerDiscoveryProvider = {
  key: 'google_cse',
  displayName: 'Google Programmable Search API',
  defaultCostPerCreditUsd: 0.005,

  async search(query: DiscoverySearchQuery, credentials) {
    const apiKey = credentials.apiKey;
    const cx = credentials.secondarySecret;
    if (!apiKey || !cx) {
      throw new Error('Google Custom Search requires both API key and Search Engine ID (CX)');
    }

    const location = [query.city, query.state, query.country].filter(Boolean).join(' ');
    const baseKw = query.keywords[0] || query.productName || 'B2B buyer';
    const q = [baseKw, query.buyerCategory, location].filter(Boolean).join(' ');

    const candidates: DiscoveredBuyerCandidate[] = [];
    let creditsUsed = 0;

    for (let start = 1; start <= Math.min(21, query.maxResults); start += 10) {
      const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(apiKey)}&cx=${encodeURIComponent(cx)}&q=${encodeURIComponent(q)}&start=${start}`;
      const resp = await fetchWithRetry(url, { method: 'GET' });
      creditsUsed++;

      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`Google CSE HTTP ${resp.status}: ${text.slice(0, 150)}`);
      }

      const data = (await resp.json()) as CseResponse;
      if (!data.items?.length) break;

      for (const item of data.items) {
        if (!item.link || !item.title) continue;
        candidates.push({
          provider: 'google_cse',
          providerExternalId: item.link,
          companyName: item.title.split('|')[0].split(' - ')[0].trim(),
          website: item.link,
          country: query.country,
          state: query.state,
          city: query.city,
          industry: query.industry,
          buyerCategory: query.buyerCategory,
          description: item.snippet,
          sourceUrl: item.link,
          relevanceEvidence: item.snippet ? [item.snippet] : [`Matched Google search "${q}"`],
        });
      }
      if (candidates.length >= query.maxResults) break;
    }

    return {
      candidates: candidates.slice(0, query.maxResults),
      creditsUsed,
    };
  },
};
