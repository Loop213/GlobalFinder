import mongoose from 'mongoose';
import {
  Buyer,
  BuyerSource,
  Company,
  EmailHistory,
  IBuyer,
} from '../models';
import {
  normalizeCompanyName,
  normalizeDomain,
  normalizeEmail,
} from '../utils/sanitize';
import { normalizePhoneNumber } from './phoneService';

export interface DuplicateMatch {
  buyer: IBuyer;
  matchType: 'exact_email' | 'exact_domain' | 'exact_phone' | 'provider_id' | 'fuzzy_company_location';
  confidence: number;
  conflictingFields: string[];
}

function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) || 0) + 1);
  }
  let intersection = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) || 0;
    if (count > 0) {
      bigramsA.set(bg, count - 1);
      intersection++;
    }
  }
  return (2 * intersection) / (a.length + b.length - 2);
}

function getConflictingFields(
  existing: Partial<IBuyer>,
  candidate: {
    companyName?: string;
    contactName?: string;
    email?: string;
    phone?: string;
    website?: string;
    country?: string;
    city?: string;
    buyerType?: string;
  }
): string[] {
  const conflicts: string[] = [];
  if (
    candidate.companyName &&
    existing.companyName &&
    candidate.companyName.toLowerCase() !== existing.companyName.toLowerCase()
  ) {
    conflicts.push('companyName');
  }
  if (
    candidate.contactName &&
    existing.contactName &&
    candidate.contactName.toLowerCase() !== existing.contactName.toLowerCase()
  ) {
    conflicts.push('contactName');
  }
  if (
    candidate.email &&
    existing.email &&
    candidate.email.toLowerCase() !== existing.email.toLowerCase()
  ) {
    conflicts.push('email');
  }
  if (candidate.phone && existing.phone && candidate.phone !== existing.phone) {
    conflicts.push('phone');
  }
  if (
    candidate.website &&
    existing.website &&
    normalizeDomain(candidate.website) !== normalizeDomain(existing.website)
  ) {
    conflicts.push('website');
  }
  if (candidate.country && existing.country && candidate.country !== existing.country) {
    conflicts.push('country');
  }
  return conflicts;
}

/**
 * Finds exact and fuzzy duplicate buyer records within an organization.
 * Allows multiple distinct contacts at the same company when email & contactName differ.
 */
export async function findDuplicateBuyers(
  organizationId: string,
  candidate: {
    companyName: string;
    contactName?: string;
    email?: string;
    phone?: string;
    website?: string;
    country?: string;
    city?: string;
    providerExternalId?: string;
    dataProvider?: string;
  },
  excludeBuyerId?: string
): Promise<DuplicateMatch[]> {
  const matches: DuplicateMatch[] = [];
  const seenIds = new Set<string>();
  const baseFilter: Record<string, unknown> = {
    organizationId: new mongoose.Types.ObjectId(organizationId),
    isMerged: false,
  };
  if (excludeBuyerId) {
    baseFilter._id = { $ne: new mongoose.Types.ObjectId(excludeBuyerId) };
  }

  const normEmail = normalizeEmail(candidate.email);
  const normDomain = normalizeDomain(candidate.website);
  const normCompany = normalizeCompanyName(candidate.companyName);
  const phoneNorm = candidate.phone
    ? normalizePhoneNumber(candidate.phone, candidate.country).normalizedPhone
    : undefined;

  // 1. Exact email match
  if (normEmail) {
    const byEmail = await Buyer.find({ ...baseFilter, normalizedEmail: normEmail }).limit(5);
    for (const b of byEmail) {
      seenIds.add(b._id.toString());
      matches.push({
        buyer: b,
        matchType: 'exact_email',
        confidence: 100,
        conflictingFields: getConflictingFields(b, candidate),
      });
    }
  }

  // 2. Exact provider external ID
  if (candidate.providerExternalId && candidate.dataProvider) {
    const byProvider = await Buyer.find({
      ...baseFilter,
      dataProvider: candidate.dataProvider,
      providerExternalId: candidate.providerExternalId,
    }).limit(5);
    for (const b of byProvider) {
      if (seenIds.has(b._id.toString())) continue;
      seenIds.add(b._id.toString());
      matches.push({
        buyer: b,
        matchType: 'provider_id',
        confidence: 98,
        conflictingFields: getConflictingFields(b, candidate),
      });
    }
  }

  // 3. Exact normalized phone
  if (phoneNorm) {
    const byPhone = await Buyer.find({ ...baseFilter, normalizedPhone: phoneNorm }).limit(5);
    for (const b of byPhone) {
      if (seenIds.has(b._id.toString())) continue;
      // Allow two different contacts at same company if both have distinct emails
      if (
        normEmail &&
        b.normalizedEmail &&
        normEmail !== b.normalizedEmail &&
        candidate.contactName &&
        b.contactName &&
        candidate.contactName.toLowerCase() !== b.contactName.toLowerCase()
      ) {
        continue;
      }
      seenIds.add(b._id.toString());
      matches.push({
        buyer: b,
        matchType: 'exact_phone',
        confidence: 92,
        conflictingFields: getConflictingFields(b, candidate),
      });
    }
  }

  // 4. Exact domain match (only flagged as duplicate if same contact or no distinct email)
  if (normDomain) {
    const byDomain = await Buyer.find({ ...baseFilter, normalizedDomain: normDomain }).limit(10);
    for (const b of byDomain) {
      if (seenIds.has(b._id.toString())) continue;
      const sameContact =
        (!normEmail && !b.normalizedEmail) ||
        (normEmail && b.normalizedEmail && normEmail === b.normalizedEmail) ||
        (candidate.contactName &&
          b.contactName &&
          candidate.contactName.toLowerCase() === b.contactName.toLowerCase());

      if (sameContact) {
        seenIds.add(b._id.toString());
        matches.push({
          buyer: b,
          matchType: 'exact_domain',
          confidence: 88,
          conflictingFields: getConflictingFields(b, candidate),
        });
      }
    }
  }

  // 5. Fuzzy company name + location
  if (normCompany.length >= 3) {
    const candidates = await Buyer.find({
      ...baseFilter,
      ...(candidate.country ? { country: candidate.country } : {}),
    })
      .select('+normalizedCompanyName')
      .limit(150);

    for (const b of candidates) {
      if (seenIds.has(b._id.toString())) continue;
      const sim = diceSimilarity(normCompany, b.normalizedCompanyName);
      const sameCity =
        !candidate.city || !b.city || candidate.city.toLowerCase() === b.city.toLowerCase();

      if (sim >= 0.85 && sameCity) {
        const distinctPerson =
          normEmail &&
          b.normalizedEmail &&
          normEmail !== b.normalizedEmail &&
          candidate.contactName &&
          b.contactName &&
          candidate.contactName.toLowerCase() !== b.contactName.toLowerCase();
        if (distinctPerson) continue;

        seenIds.add(b._id.toString());
        matches.push({
          buyer: b,
          matchType: 'fuzzy_company_location',
          confidence: Math.round(sim * 100),
          conflictingFields: getConflictingFields(b, candidate),
        });
      }
    }
  }

  return matches.sort((a, b) => b.confidence - a.confidence);
}

/**
 * Ensures a Company record exists for the buyer so multiple contacts can share a company entity.
 */
export async function upsertCompanyForBuyer(
  organizationId: string,
  data: {
    companyName: string;
    website?: string;
    industry?: string;
    companySize?: string;
    country?: string;
    state?: string;
    city?: string;
    address?: string;
    postalCode?: string;
    description?: string;
    linkedinUrl?: string;
    isDemo?: boolean;
  }
) {
  const normalizedName = normalizeCompanyName(data.companyName) || data.companyName.toLowerCase();
  const normalizedDomain = normalizeDomain(data.website);

  let existing = null;
  if (normalizedDomain) {
    existing = await Company.findOne({ organizationId, normalizedDomain });
  }
  if (!existing) {
    existing = await Company.findOne({
      organizationId,
      normalizedName,
      ...(data.country ? { country: data.country } : {}),
    });
  }

  if (existing) {
    return existing;
  }

  return Company.create({
    organizationId,
    name: data.companyName,
    normalizedName,
    website: data.website,
    normalizedDomain,
    industry: data.industry,
    companySize: data.companySize,
    country: data.country,
    state: data.state,
    city: data.city,
    address: data.address,
    postalCode: data.postalCode,
    description: data.description,
    linkedinUrl: data.linkedinUrl,
    isDemo: Boolean(data.isDemo),
  });
}

/**
 * Merges secondary duplicate buyer records into a primary record, preserving sources, notes, tags, and email history.
 */
export async function mergeBuyers(params: {
  organizationId: string;
  primaryBuyerId: string;
  duplicateBuyerIds: string[];
  fieldOverrides?: Partial<IBuyer>;
}): Promise<IBuyer> {
  const primary = await Buyer.findOne({
    _id: params.primaryBuyerId,
    organizationId: params.organizationId,
    isMerged: false,
  });
  if (!primary) {
    throw new Error('Primary buyer record not found');
  }

  const duplicates = await Buyer.find({
    _id: { $in: params.duplicateBuyerIds, $ne: primary._id },
    organizationId: params.organizationId,
    isMerged: false,
  });

  if (!duplicates.length) {
    return primary;
  }

  const tagSet = new Set(primary.tags || []);
  const productSet = new Set(primary.relevantProducts || []);
  const evidenceSet = new Set(primary.relevanceEvidence || []);
  const mergedNotes = [...(primary.notes || [])];

  for (const dup of duplicates) {
    if (!primary.contactName && dup.contactName) primary.contactName = dup.contactName;
    if (!primary.designation && dup.designation) primary.designation = dup.designation;
    if (!primary.email && dup.email) {
      primary.email = dup.email;
      primary.normalizedEmail = dup.normalizedEmail;
      primary.emailStatus = dup.emailStatus;
    }
    if (!primary.phone && dup.phone) {
      primary.phone = dup.phone;
      primary.normalizedPhone = dup.normalizedPhone;
    }
    if (!primary.website && dup.website) {
      primary.website = dup.website;
      primary.normalizedDomain = dup.normalizedDomain;
    }
    if (!primary.linkedinUrl && dup.linkedinUrl) primary.linkedinUrl = dup.linkedinUrl;
    if (!primary.description && dup.description) primary.description = dup.description;

    (dup.tags || []).forEach((t) => tagSet.add(t));
    (dup.relevantProducts || []).forEach((p) => productSet.add(p));
    (dup.relevanceEvidence || []).forEach((e) => evidenceSet.add(e));
    (dup.notes || []).forEach((n) => mergedNotes.push(n));

    // Re-point source provenance & email history
    await BuyerSource.updateMany(
      { organizationId: params.organizationId, buyerId: dup._id },
      { $set: { buyerId: primary._id } }
    );
    await EmailHistory.updateMany(
      { organizationId: params.organizationId, buyerId: dup._id },
      { $set: { buyerId: primary._id } }
    );

    dup.isMerged = true;
    dup.mergedIntoId = primary._id;
    await dup.save();
  }

  if (params.fieldOverrides) {
    const allowed: (keyof IBuyer)[] = [
      'companyName',
      'contactName',
      'designation',
      'email',
      'phone',
      'website',
      'country',
      'state',
      'city',
      'buyerType',
      'industry',
    ];
    for (const key of allowed) {
      const val = params.fieldOverrides[key];
      if (val !== undefined) {
        (primary as unknown as Record<string, unknown>)[key] = val;
      }
    }
  }

  primary.tags = Array.from(tagSet);
  primary.relevantProducts = Array.from(productSet);
  primary.relevanceEvidence = Array.from(evidenceSet);
  primary.notes = mergedNotes;
  await primary.save();

  return primary;
}
