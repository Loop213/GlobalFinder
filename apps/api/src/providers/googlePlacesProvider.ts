import { fetchWithRetry } from './baseProvider';
import {
  BuyerDiscoveryProvider,
  DiscoveredBuyerCandidate,
  DiscoverySearchQuery,
} from './types';

interface PlacesTextSearchResponse {
  places?: {
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    internationalPhoneNumber?: string;
    nationalPhoneNumber?: string;
    websiteUri?: string;
    googleMapsUri?: string;
    primaryTypeDisplayName?: { text?: string };
    addressComponents?: { longText?: string; types?: string[] }[];
  }[];
  nextPageToken?: string;
}

export const googlePlacesProvider: BuyerDiscoveryProvider = {
  key: 'google_places',
  displayName: 'Google Places API',
  defaultCostPerCreditUsd: 0.032,

  async search(query: DiscoverySearchQuery, credentials) {
    const apiKey = credentials.apiKey;
    if (!apiKey) throw new Error('Google Places API key missing');

    const locationParts = [query.city, query.state, query.country].filter(Boolean).join(', ');
    const textQueries = (query.keywords.length ? query.keywords : [query.productName || 'wholesaler']).slice(0, 2);

    const candidates: DiscoveredBuyerCandidate[] = [];
    const seenPlaceIds = new Set<string>();
    let creditsUsed = 0;

    for (const kw of textQueries) {
      if (candidates.length >= query.maxResults) break;
      let pageToken: string | undefined;

      for (let page = 0; page < 2; page++) {
        if (candidates.length >= query.maxResults) break;
        const textQuery = [kw, query.buyerCategory, locationParts].filter(Boolean).join(' ');

        const resp = await fetchWithRetry('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask':
              'places.id,places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.primaryTypeDisplayName,places.addressComponents,nextPageToken',
          },
          body: JSON.stringify({
            textQuery,
            maxResultCount: Math.min(20, query.maxResults - candidates.length),
            ...(pageToken ? { pageToken } : {}),
          }),
        });

        creditsUsed++;
        if (!resp.ok) {
          const errText = await resp.text();
          throw new Error(`Google Places HTTP ${resp.status}: ${errText.slice(0, 150)}`);
        }

        const data = (await resp.json()) as PlacesTextSearchResponse;
        for (const place of data.places || []) {
          if (!place.id || seenPlaceIds.has(place.id)) continue;
          seenPlaceIds.add(place.id);

          const getComp = (type: string) =>
            place.addressComponents?.find((c) => c.types?.includes(type))?.longText;

          candidates.push({
            provider: 'google_places',
            providerExternalId: place.id,
            companyName: place.displayName?.text || 'Unnamed Business',
            phone: place.internationalPhoneNumber || place.nationalPhoneNumber,
            website: place.websiteUri,
            country: getComp('country') || query.country,
            state: getComp('administrative_area_level_1') || query.state,
            city: getComp('locality') || query.city,
            address: place.formattedAddress,
            postalCode: getComp('postal_code') || query.postalCode,
            industry: place.primaryTypeDisplayName?.text || query.industry,
            buyerCategory: query.buyerCategory || place.primaryTypeDisplayName?.text,
            sourceUrl: place.googleMapsUri || place.websiteUri,
            relevanceEvidence: [
              `Matched Google Places query "${textQuery}"`,
              ...(place.primaryTypeDisplayName?.text
                ? [`Listed business type: ${place.primaryTypeDisplayName.text}`]
                : []),
            ],
          });
        }

        if (!data.nextPageToken) break;
        pageToken = data.nextPageToken;
      }
    }

    return {
      candidates: candidates.slice(0, query.maxResults),
      creditsUsed,
    };
  },
};
