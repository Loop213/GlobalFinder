import {
  BUYER_CATEGORIES,
  BuyerCategory,
  EmailTemplateType,
  LEAD_PRIORITIES,
  LeadPriority,
} from '@gbf/shared';
import { z } from 'zod';
import { env } from '../config/env';
import { ApiUsageLog } from '../models';

export interface ClassificationOutput {
  buyerType: BuyerCategory;
  relevanceScore: number;
  productMatch: boolean;
  businessType: string;
  evidence: string[];
  confidenceScore: number;
  priority: LeadPriority;
  recommendedAction: string;
  classificationReason: string;
  needsReview: boolean;
}

const classificationSchema = z.object({
  buyerType: z.enum(BUYER_CATEGORIES).default('Unknown'),
  relevanceScore: z.number().min(0).max(100),
  productMatch: z.boolean(),
  businessType: z.string(),
  evidence: z.array(z.string()),
  confidenceScore: z.number().min(0).max(100),
  priority: z.enum(LEAD_PRIORITIES),
  recommendedAction: z.string(),
  classificationReason: z.string(),
  needsReview: z.boolean().optional().default(false),
});

interface InteractionsResponse {
  status?: string;
  steps?: {
    type?: string;
    content?: { type?: string; text?: string }[];
  }[];
  outputs?: { type?: string; text?: string }[];
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const firstBracket = trimmed.indexOf('[');
  const start =
    firstBrace === -1
      ? firstBracket
      : firstBracket === -1
        ? firstBrace
        : Math.min(firstBrace, firstBracket);
  if (start > 0) return trimmed.slice(start);
  return trimmed;
}

async function invokeGeminiInteractions(
  key: string,
  model: string,
  prompt: string
): Promise<{ ok: true; text: string } | { ok: false; status: number; errText: string }> {
  const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': key,
    },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      model,
      input: prompt,
    }),
  });

  if (!resp.ok) {
    return { ok: false, status: resp.status, errText: await resp.text() };
  }

  const data = (await resp.json()) as InteractionsResponse;
  const stepTexts = (data.steps || [])
    .filter((s) => s.type === 'model_output')
    .flatMap((s) => s.content || [])
    .map((c) => c.text || '')
    .filter(Boolean);
  const outputTexts = (data.outputs || []).map((o) => o.text || '').filter(Boolean);
  const rawText = stepTexts.join('\n') || outputTexts.join('\n');
  return { ok: true, text: rawText };
}

async function callGeminiJson<T>(params: {
  organizationId: string;
  userId?: string;
  apiKey?: string;
  operation: string;
  prompt: string;
  responseSchema?: Record<string, unknown>;
}): Promise<{ data: T | null; usedFallback: boolean; reason?: string }> {
  const key = params.apiKey || env.GEMINI_API_KEY;
  if (!key || key.startsWith('your-')) {
    return {
      data: null,
      usedFallback: true,
      reason: 'GEMINI_API_KEY is not configured; using deterministic fallback/review state',
    };
  }

  const startedAt = Date.now();
  const primaryModel = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const fallbackModel = 'gemini-3.5-flash-lite';

  try {
    let result = await invokeGeminiInteractions(key, primaryModel, params.prompt);

    if (
      !result.ok &&
      (result.status === 404 || result.status === 503) &&
      primaryModel !== fallbackModel
    ) {
      result = await invokeGeminiInteractions(key, fallbackModel, params.prompt);
    }

    const latencyMs = Date.now() - startedAt;

    if (!result.ok) {
      await ApiUsageLog.create({
        organizationId: params.organizationId,
        userId: params.userId,
        providerKey: 'gemini',
        operation: params.operation,
        creditsUsed: 1,
        estimatedCostUsd: 0.002,
        latencyMs,
        status: result.status === 429 ? 'rate_limited' : 'error',
        errorMessage: `HTTP ${result.status}: ${result.errText.slice(0, 200)}`,
      });
      return { data: null, usedFallback: true, reason: `Gemini HTTP ${result.status}` };
    }

    const parsed = JSON.parse(extractJsonText(result.text)) as T;

    await ApiUsageLog.create({
      organizationId: params.organizationId,
      userId: params.userId,
      providerKey: 'gemini',
      operation: params.operation,
      creditsUsed: 1,
      estimatedCostUsd: 0.002,
      latencyMs,
      status: 'success',
    });

    return { data: parsed, usedFallback: false };
  } catch (err) {
    await ApiUsageLog.create({
      organizationId: params.organizationId,
      userId: params.userId,
      providerKey: 'gemini',
      operation: params.operation,
      creditsUsed: 0,
      estimatedCostUsd: 0,
      latencyMs: Date.now() - startedAt,
      status: 'error',
      errorMessage: err instanceof Error ? err.message : 'Unknown Gemini failure',
    });
    return {
      data: null,
      usedFallback: true,
      reason: err instanceof Error ? err.message : 'Gemini API call failed',
    };
  }
}

/**
 * Classifies a discovered business strictly from collected evidence.
 * Never fabricates import history, contacts, or purchasing intent.
 */
export async function classifyBuyerWithAI(params: {
  organizationId: string;
  userId?: string;
  geminiApiKey?: string;
  buyer: {
    companyName: string;
    website?: string;
    industry?: string;
    country?: string;
    description?: string;
    designation?: string;
    relevantProducts?: string[];
    relevanceEvidence?: string[];
    sourceUrl?: string;
  };
  product: {
    name: string;
    offeringType: string;
    category: string;
    description: string;
    targetBuyerCategories?: string[];
    keywords?: string[];
  };
}): Promise<ClassificationOutput> {
  const evidencePool = [
    params.buyer.description,
    params.buyer.industry,
    ...(params.buyer.relevanceEvidence || []),
    ...(params.buyer.relevantProducts || []),
  ].filter((x): x is string => Boolean(x && x.trim().length > 0));

  if (evidencePool.length === 0 && !params.buyer.website) {
    return {
      buyerType: 'Unknown',
      relevanceScore: 20,
      productMatch: false,
      businessType: params.buyer.industry || 'Insufficient source data',
      evidence: [],
      confidenceScore: 25,
      priority: 'Low-priority lead',
      recommendedAction: 'Needs Review: collect website description or public business evidence first.',
      classificationReason:
        'Insufficient collected source evidence to classify business without guessing.',
      needsReview: true,
    };
  }

  const prompt = `You are a strict B2B trade & recruitment intelligence analyst.
Classify the candidate company ONLY using the provided collected facts.
NEVER invent import history, revenue, contact details, or purchasing intent.
If evidence is insufficient or ambiguous, set buyerType to "Unknown" and needsReview to true.

Allowed buyerType values: ${JSON.stringify(BUYER_CATEGORIES)}
Allowed priority values: ${JSON.stringify(LEAD_PRIORITIES)}

Seller Product/Service:
${JSON.stringify(params.product, null, 2)}

Collected Buyer Record:
${JSON.stringify(params.buyer, null, 2)}

Return ONLY valid JSON with exact keys:
{
  "buyerType": string,
  "relevanceScore": number (0-100),
  "productMatch": boolean,
  "businessType": string,
  "evidence": string[] (quote or reference ONLY facts present in Collected Buyer Record),
  "confidenceScore": number (0-100),
  "priority": string,
  "recommendedAction": string,
  "classificationReason": string,
  "needsReview": boolean
}`;

  const aiResp = await callGeminiJson<ClassificationOutput>({
    organizationId: params.organizationId,
    userId: params.userId,
    apiKey: params.geminiApiKey,
    operation: 'classify_buyer',
    prompt,
  });

  if (aiResp.data) {
    const validated = classificationSchema.safeParse(aiResp.data);
    if (validated.success) {
      return {
        ...validated.data,
        needsReview:
          validated.data.needsReview ||
          validated.data.buyerType === 'Unknown' ||
          validated.data.confidenceScore < 55,
      };
    }
  }

  // Deterministic evidence-only fallback when GEMINI_API_KEY is absent/unavailable
  const text = evidencePool.join(' ').toLowerCase();
  let buyerType: BuyerCategory = 'Unknown';
  if (/\bwholesale|wholesaler|bulk\b/.test(text)) buyerType = 'Wholesaler';
  else if (/\bimport|importer\b/.test(text)) buyerType = 'Importer';
  else if (/\bdistribut|distributor\b/.test(text)) buyerType = 'Distributor';
  else if (/\bwellness|yoga|meditation|spa|sound healing\b/.test(text)) buyerType = 'Wellness store';
  else if (/\bdecor|showroom|furniture|interior|homeware\b/.test(text))
    buyerType = 'Home decor showroom';
  else if (/\bstaffing|talent acquisition|recruitment|recruiting\b/.test(text))
    buyerType = 'Staffing company';
  else if (/\bretail|boutique|shop|store\b/.test(text)) buyerType = 'Retailer';
  else if (/\be-commerce|ecommerce|online store\b/.test(text)) buyerType = 'E-commerce company';

  const productTokens = [
    params.product.name,
    params.product.category,
    ...(params.product.keywords || []),
  ]
    .filter(Boolean)
    .map((k) => k.toLowerCase());
  const matchedTokens = productTokens.filter((t) => text.includes(t));
  const productMatch = matchedTokens.length > 0;
  const relevanceScore = productMatch ? 72 : buyerType !== 'Unknown' ? 48 : 25;
  const needsReview = buyerType === 'Unknown' || !productMatch;

  return {
    buyerType,
    relevanceScore,
    productMatch,
    businessType: params.buyer.industry || 'Unclassified business',
    evidence: evidencePool.slice(0, 3),
    confidenceScore: productMatch ? 70 : 40,
    priority: relevanceScore >= 70 ? 'Warm lead' : 'Cold lead',
    recommendedAction: needsReview
      ? 'Needs Review: verify company product assortment manually before outreach.'
      : `Proceed with ${params.product.offeringType === 'service' ? 'service partnership' : 'wholesale'} introduction.`,
    classificationReason: aiResp.reason
      ? `Evidence-based deterministic classification (${aiResp.reason}).`
      : 'Classified from collected text evidence.',
    needsReview,
  };
}

export async function generateSearchKeywordsWithAI(params: {
  organizationId: string;
  userId?: string;
  geminiApiKey?: string;
  productName: string;
  offeringType: 'product' | 'service';
  category: string;
  country?: string;
  state?: string;
  city?: string;
  buyerCategory?: string;
  contactDesignation?: string;
}): Promise<{ keywords: string[]; source: 'gemini' | 'deterministic' }> {
  const prompt = `Generate 10 high-intent B2B buyer search keyword combinations (no fabricated companies). Return ONLY valid JSON:
{ "keywords": string[] }
Context:
- Offering: ${params.productName} (${params.offeringType}, ${params.category})
- Location: ${[params.city, params.state, params.country].filter(Boolean).join(', ') || 'International'}
- Target Buyer Type: ${params.buyerCategory || 'Wholesalers, Importers, Distributors, B2B buyers'}
- Contact Designation: ${params.contactDesignation || 'Buyer / Procurement / Decision Maker'}`;

  const aiResp = await callGeminiJson<{ keywords: string[] }>({
    organizationId: params.organizationId,
    userId: params.userId,
    apiKey: params.geminiApiKey,
    operation: 'generate_keywords',
    prompt,
  });

  if (aiResp.data && Array.isArray(aiResp.data.keywords) && aiResp.data.keywords.length > 0) {
    return {
      keywords: aiResp.data.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 15),
      source: 'gemini',
    };
  }

  const location = [params.city, params.state, params.country].filter(Boolean).join(' ');
  const buyerType = params.buyerCategory || (params.offeringType === 'service' ? 'companies' : 'wholesalers');
  const base = params.productName;
  const fallback = [
    `${base} ${buyerType} ${location}`.trim(),
    `${base} importer ${params.country || ''}`.trim(),
    `${base} distributor ${location}`.trim(),
    `${params.category} ${buyerType} ${params.city || params.country || ''}`.trim(),
    `buy ${base} wholesale ${params.country || ''}`.trim(),
    `${base} supplier inquiry ${location}`.trim(),
    params.contactDesignation
      ? `${params.contactDesignation} ${params.category} ${location}`.trim()
      : `${base} B2B retailer ${location}`.trim(),
  ];
  return {
    keywords: Array.from(new Set(fallback)).filter(Boolean),
    source: 'deterministic',
  };
}

export async function generateOutreachEmailWithAI(params: {
  organizationId: string;
  userId?: string;
  geminiApiKey?: string;
  templateType: EmailTemplateType;
  language: string;
  tone: 'professional' | 'consultative' | 'concise' | 'warm';
  length: 'short' | 'medium' | 'detailed';
  buyer: {
    companyName: string;
    contactName?: string;
    designation?: string;
    buyerType: string;
    country?: string;
    relevanceEvidence?: string[];
  };
  product: {
    name: string;
    offeringType: 'product' | 'service';
    description: string;
    uniqueSellingPoints: string[];
    priceRange?: string;
    minimumOrderQuantity?: number;
  };
  sender: {
    companyName: string;
    senderName: string;
    senderTitle?: string;
    physicalAddress?: string;
    optOutFooter: string;
  };
}): Promise<{ subject: string; bodyText: string; bodyHtml: string; source: 'gemini' | 'template' }> {
  const prompt = `Write a compliant, honest B2B outreach email in ${params.language}.
Tone: ${params.tone}. Length: ${params.length}. Template type: ${params.templateType}.
Rules:
- Use ONLY verified facts below. NEVER invent personal details, past purchases, or deceptive "Re:"/"Fwd:" subject lines.
- Include clear sender identification (${params.sender.senderName}, ${params.sender.companyName}) and polite opt-out wording.
- Return ONLY valid JSON: { "subject": string, "bodyText": string }

Recipient: ${JSON.stringify(params.buyer)}
Product/Service: ${JSON.stringify(params.product)}
Sender: ${JSON.stringify(params.sender)}`;

  const aiResp = await callGeminiJson<{ subject: string; bodyText: string }>({
    organizationId: params.organizationId,
    userId: params.userId,
    apiKey: params.geminiApiKey,
    operation: 'generate_email',
    prompt,
  });

  if (aiResp.data?.subject && aiResp.data?.bodyText) {
    const bodyText =
      aiResp.data.bodyText.includes('unsubscribe') || aiResp.data.bodyText.includes('opt out')
        ? aiResp.data.bodyText
        : `${aiResp.data.bodyText}\n\n---\n${params.sender.companyName}${params.sender.physicalAddress ? ` | ${params.sender.physicalAddress}` : ''}\n${params.sender.optOutFooter}`;

    const bodyHtml = bodyText
      .split('\n')
      .map((line) => (line.trim() ? `<p>${line}</p>` : '<br/>'))
      .join('\n');

    return {
      subject: aiResp.data.subject,
      bodyText,
      bodyHtml,
      source: 'gemini',
    };
  }

  const greeting = params.buyer.contactName
    ? `Dear ${params.buyer.contactName},`
    : `Hello ${params.buyer.companyName} Team,`;
  const evidenceLine = params.buyer.relevanceEvidence?.[0]
    ? `We noticed ${params.buyer.companyName}'s focus on ${params.buyer.relevanceEvidence[0].slice(0, 120)} and wanted to introduce our ${params.product.name}.`
    : `We are reaching out to ${params.buyer.companyName} as a relevant ${params.buyer.buyerType} to share our ${params.product.name} offering.`;

  const uspList = (params.product.uniqueSellingPoints || []).slice(0, 3);
  const uspBlock = uspList.length
    ? `\nKey highlights:\n${uspList.map((u) => `• ${u}`).join('\n')}\n`
    : '';

  const subject = `${params.product.name} — ${params.templateType} for ${params.buyer.companyName}`;
  const bodyText = `${greeting}

${evidenceLine}

At ${params.sender.companyName}, we supply ${params.product.name} (${params.product.description.slice(0, 180)}).${uspBlock}
${params.product.minimumOrderQuantity ? `Minimum Order Quantity: ${params.product.minimumOrderQuantity} units.\n` : ''}${params.product.priceRange ? `Indicative Range: ${params.product.priceRange}.\n` : ''}
Would you be open to a brief 15-minute call or receiving our product catalogue for review?

Best regards,
${params.sender.senderName}${params.sender.senderTitle ? `\n${params.sender.senderTitle}` : ''}
${params.sender.companyName}${params.sender.physicalAddress ? `\n${params.sender.physicalAddress}` : ''}

---
${params.sender.optOutFooter}`;

  const bodyHtml = bodyText
    .split('\n')
    .map((line) => (line.trim() ? `<p>${line}</p>` : '<br/>'))
    .join('\n');

  return { subject, bodyText, bodyHtml, source: 'template' };
}
