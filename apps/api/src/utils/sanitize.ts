/**
 * Recursively removes MongoDB query operators ($-prefixed keys) from untrusted input.
 */
export function stripMongoOperators<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripMongoOperators(item)) as unknown as T;
  }
  if (input !== null && typeof input === 'object' && !(input instanceof Date)) {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('\0')) continue;
      clean[key] = stripMongoOperators(value);
    }
    return clean as T;
  }
  return input;
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) on import/export.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value).replace(/\0/g, '').trim();
  if (!str) return '';
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function stripHtml(input?: string | null): string {
  if (!input) return '';
  return input.replace(/<[^>]*>?/gm, '').trim();
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeEmail(email?: string | null): string | undefined {
  if (!email) return undefined;
  const trimmed = email.trim().toLowerCase();
  return trimmed || undefined;
}

export function normalizeDomain(urlOrHost?: string | null): string | undefined {
  if (!urlOrHost) return undefined;
  let value = urlOrHost.trim().toLowerCase();
  if (!value) return undefined;
  try {
    if (!/^https?:\/\//i.test(value)) {
      value = `https://${value}`;
    }
    const parsed = new URL(value);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return value.replace(/^www\./, '').split('/')[0] || undefined;
  }
}

export function normalizeCompanyName(name?: string | null): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/\b(llc|inc|ltd|limited|corp|corporation|co|pvt|gmbh|sarl|pty)\b\.?/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
