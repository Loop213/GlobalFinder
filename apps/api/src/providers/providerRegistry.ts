import { apolloProvider } from './apolloProvider';
import { geminiSearchProvider } from './geminiSearchProvider';
import { googleCseProvider } from './googleCseProvider';
import { googlePlacesProvider } from './googlePlacesProvider';
import { hunterProvider } from './hunterProvider';
import { BuyerDiscoveryProvider } from './types';

export const PROVIDER_REGISTRY: Record<string, BuyerDiscoveryProvider> = {
  google_places: googlePlacesProvider,
  google_cse: googleCseProvider,
  apollo: apolloProvider,
  hunter: hunterProvider,
  gemini_search: geminiSearchProvider,
};

export function getProviderAdapter(key: string): BuyerDiscoveryProvider | undefined {
  return PROVIDER_REGISTRY[key];
}

export * from './types';
export * from './baseProvider';
