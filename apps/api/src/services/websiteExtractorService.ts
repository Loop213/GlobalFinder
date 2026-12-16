import { normalizeEmail } from '../utils/sanitize';

export interface ExtractedWebsiteData {
  website: string;
  pagesScanned: string[];
  companyTitle: string | null;
  description: string | null;
  publicEmails: string[];
  publicPhones: string[];
  linkedinUrl: string | null;
  relevanceEvidence: string[];
  robotsPermitted: boolean;
  warnings: string[];
}

const PUBLIC_PATHS = ['', '/about', '/about-us', '/contact', '/contact-us', '/products', '/wholesale', '/suppliers', '/careers'];

async function checkRobotsAllowed(origin: string): Promise<boolean> {
  try {
    const resp = await fetch(`${origin}/robots.txt`, {
      signal: AbortSignal.timeout(3000),
      headers: { 'User-Agent': 'GlobalBuyerFinderBot/1.0 (+respectful-b2b-research)' },
    });
    if (!resp.ok) return true;
    const text = await resp.text();
    const lines = text.split(/\r?\n/);
    let inWildcard = false;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (/^user-agent:\s*\*/i.test(line)) {
        inWildcard = true;
      } else if (/^user-agent:/i.test(line)) {
        inWildcard = false;
      } else if (inWildcard && /^disallow:\s*\/\s*$/i.test(line)) {
        return false;
      }
    }
    return true;
  } catch {
    return true;
  }
}

function stripTagsToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts publicly listed business contact metadata from permitted company pages.
 * Respects robots.txt and never invents unavailable fields.
 */
export async function extractPublicWebsiteInfo(rawUrl: string): Promise<ExtractedWebsiteData> {
  let targetUrl = rawUrl.trim();
  if (!/^https?:\/\//i.test(targetUrl)) {
    targetUrl = `https://${targetUrl}`;
  }

  const parsed = new URL(targetUrl);
  const origin = parsed.origin;
  const warnings: string[] = [];

  const robotsPermitted = await checkRobotsAllowed(origin);
  if (!robotsPermitted) {
    return {
      website: origin,
      pagesScanned: [],
      companyTitle: null,
      description: null,
      publicEmails: [],
      publicPhones: [],
      linkedinUrl: null,
      relevanceEvidence: [],
      robotsPermitted: false,
      warnings: ['Website robots.txt disallows automated crawling; use manual research instead.'],
    };
  }

  const emailSet = new Set<string>();
  const phoneSet = new Set<string>();
  const pagesScanned: string[] = [];
  const evidenceSet = new Set<string>();
  let companyTitle: string | null = null;
  let description: string | null = null;
  let linkedinUrl: string | null = null;

  for (const suffix of PUBLIC_PATHS) {
    const pageUrl = `${origin}${suffix}`;
    try {
      const resp = await fetch(pageUrl, {
        signal: AbortSignal.timeout(4500),
        headers: {
          'User-Agent': 'GlobalBuyerFinderBot/1.0 (+public-business-contact-discovery)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (!resp.ok) continue;
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('text/html')) continue;

      const html = await resp.text();
      pagesScanned.push(pageUrl);

      if (!companyTitle) {
        const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
        if (titleMatch) companyTitle = titleMatch[1].trim().slice(0, 160);
      }
      if (!description) {
        const metaDesc =
          html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
          html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
        if (metaDesc) description = metaDesc[1].trim().slice(0, 500);
      }
      if (!linkedinUrl) {
        const liMatch = html.match(/https?:\/\/(?:www\.)?linkedin\.com\/company\/[a-zA-Z0-9_-]+/i);
        if (liMatch) linkedinUrl = liMatch[0];
      }

      // Extract public business emails (skip image/asset & placeholder false positives)
      const emails = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
      for (const e of emails) {
        const norm = normalizeEmail(e);
        if (
          norm &&
          !/\.(png|jpg|jpeg|gif|svg|webp|css|js)$/i.test(norm) &&
          !/^(your|example|test|name|user|email)@(email|example|domain|company)\./i.test(norm)
        ) {
          emailSet.add(norm);
        }
      }

      // Extract public tel: links
      const telLinks = html.match(/href=["']tel:([^"']+)["']/gi) || [];
      for (const t of telLinks) {
        const num = t.replace(/href=["']tel:/i, '').replace(/["']$/, '').trim();
        if (num.length >= 7) phoneSet.add(num);
      }

      const plainText = stripTagsToText(html);
      if (suffix && plainText.length > 80) {
        if (suffix.includes('wholesale') || suffix.includes('supplier')) {
          evidenceSet.add(`Public ${suffix} page found: ${plainText.slice(0, 160)}`);
        } else if (suffix.includes('careers')) {
          evidenceSet.add(`Public careers page active at ${pageUrl}`);
        }
      }
    } catch {
      // Skip unreachable subpaths cleanly
    }
  }

  if (pagesScanned.length === 0) {
    warnings.push('No public HTML pages could be retrieved; website may block bots or require manual inspection.');
  }

  return {
    website: origin,
    pagesScanned,
    companyTitle,
    description,
    publicEmails: Array.from(emailSet).slice(0, 10),
    publicPhones: Array.from(phoneSet).slice(0, 10),
    linkedinUrl,
    relevanceEvidence: Array.from(evidenceSet),
    robotsPermitted: true,
    warnings,
  };
}
