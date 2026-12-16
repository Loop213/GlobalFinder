import { env } from '../config/env';
import {
  BuyerDiscoveryProvider,
  DiscoveredBuyerCandidate,
  DiscoverySearchQuery,
} from './types';

interface InteractionsResp {
  steps?: {
    type?: string;
    content?: { type?: string; text?: string }[];
  }[];
  outputs?: { type?: string; text?: string }[];
}

export const geminiSearchProvider: BuyerDiscoveryProvider = {
  key: 'gemini_search',
  displayName: 'Gemini Google Search Grounding',
  defaultCostPerCreditUsd: 0.01,

  async search(query: DiscoverySearchQuery, credentials) {
    const apiKey = credentials.apiKey;
    if (!apiKey || apiKey.startsWith('your-')) {
      throw new Error('Gemini API key missing');
    }

    const location = [query.city, query.state, query.country].filter(Boolean).join(', ');
    const topic = query.keywords.join(', ') || query.productName || 'B2B wholesalers';
    const prompt = `Use Google Search ONLY (do not invent any business) to find up to ${Math.min(
      10,
      query.maxResults
    )} real B2B businesses matching:
- Product/Service: ${topic}
- Buyer Category: ${query.buyerCategory || 'Wholesaler / Importer / Distributor / Direct Client'}
- Location: ${location || 'International'}
${query.contactDesignation ? `- Target Contact Role: ${query.contactDesignation}` : ''}

Return ONLY valid JSON array of objects with keys:
[{"companyName": string, "website": string|null, "phone": string|null, "email": string|null, "address": string|null, "city": string|null, "state": string|null, "country": string|null, "description": string, "sourceUrl": string}]
If no real businesses are found via Google Search, return [].`;

    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        model: env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
        input: prompt,
        tools: [{ type: 'google_search' }],
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Gemini Search Grounding HTTP ${resp.status}: ${errText.slice(0, 180)}`);
    }

    const data = (await resp.json()) as InteractionsResp;
    const rawText =
      (data.steps || [])
        .filter((s) => s.type === 'model_output')
        .flatMap((s) => s.content || [])
        .map((c) => c.text || '')
        .join('\n') ||
      (data.outputs || []).map((o) => o.text || '').join('\n');

    const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const jsonStr = fenced ? fenced[1].trim() : rawText.slice(rawText.indexOf('['));
    const parsed = JSON.parse(jsonStr) as {
      companyName?: string;
      website?: string | null;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
      city?: string | null;
      state?: string | null;
      country?: string | null;
      description?: string;
      sourceUrl?: string;
    }[];

    if (!Array.isArray(parsed)) {
      return { candidates: [], creditsUsed: 1 };
    }

    const candidates: DiscoveredBuyerCandidate[] = parsed
      .filter((item) => item.companyName && item.sourceUrl)
      .map((item) => ({
        provider: 'gemini_search',
        providerExternalId: item.sourceUrl || item.website || item.companyName,
        companyName: item.companyName!.trim(),
        website: item.website || undefined,
        phone: item.phone || undefined,
        email: item.email || undefined,
        address: item.address || undefined,
        city: item.city || query.city,
        state: item.state || query.state,
        country: item.country || query.country,
        industry: query.industry,
        buyerCategory: query.buyerCategory,
        description: item.description || undefined,
        sourceUrl: item.sourceUrl,
        relevanceEvidence: [
          ...(item.description ? [item.description] : []),
          `Grounded via Google Search (${item.sourceUrl})`,
        ],
      }));

    return {
      candidates: candidates.slice(0, query.maxResults),
      creditsUsed: 1,
    };
  },
};
