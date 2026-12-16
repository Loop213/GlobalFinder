import { CountryCode, parsePhoneNumberFromString } from 'libphonenumber-js';

export interface PhoneNormalizationResult {
  raw: string;
  normalizedPhone?: string;
  extension?: string;
  country?: string;
  callingCode?: string;
  isValidFormat: boolean;
  note: string;
}

const COUNTRY_NAME_TO_ISO: Record<string, CountryCode> = {
  'united states': 'US',
  usa: 'US',
  us: 'US',
  'united kingdom': 'GB',
  uk: 'GB',
  gb: 'GB',
  canada: 'CA',
  australia: 'AU',
  germany: 'DE',
  france: 'FR',
  india: 'IN',
  singapore: 'SG',
  'united arab emirates': 'AE',
  uae: 'AE',
  netherlands: 'NL',
  spain: 'ES',
  italy: 'IT',
  japan: 'JP',
};

export function resolveCountryIso(country?: string): CountryCode | undefined {
  if (!country) return undefined;
  const trimmed = country.trim();
  if (trimmed.length === 2) return trimmed.toUpperCase() as CountryCode;
  return COUNTRY_NAME_TO_ISO[trimmed.toLowerCase()];
}

/**
 * Normalizes international phone numbers to E.164 and extracts extensions.
 * Note: Format validity does not confirm an active carrier line without an authorized verification provider.
 */
export function normalizePhoneNumber(
  input?: string | null,
  countryHint?: string
): PhoneNormalizationResult {
  const raw = (input || '').trim();
  if (!raw) {
    return {
      raw: '',
      isValidFormat: false,
      note: 'No phone number provided',
    };
  }

  let working = raw;
  let extension: string | undefined;

  const extMatch = working.match(/(?:ext\.?|x|#)\s*(\d{1,6})$/i);
  if (extMatch) {
    extension = extMatch[1];
    working = working.slice(0, extMatch.index).trim();
  }

  const defaultCountry = resolveCountryIso(countryHint);
  const parsed = parsePhoneNumberFromString(working, defaultCountry);

  if (!parsed) {
    return {
      raw,
      extension,
      isValidFormat: false,
      note: 'Could not parse international phone number format',
    };
  }

  return {
    raw,
    normalizedPhone: parsed.number,
    extension: extension || (parsed.ext ? String(parsed.ext) : undefined),
    country: parsed.country || defaultCountry,
    callingCode: parsed.countryCallingCode ? `+${parsed.countryCallingCode}` : undefined,
    isValidFormat: parsed.isValid(),
    note: parsed.isValid()
      ? 'Format valid (E.164 normalized; carrier activity not externally confirmed)'
      : 'Phone number structure appears invalid for detected country',
  };
}
