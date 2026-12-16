import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import {
  BUYER_CATEGORIES,
  BUYER_EXPORT_COLUMNS,
  BuyerCategory,
  LEAD_STATUSES,
  LeadStatus,
} from '@gbf/shared';
import { Buyer, BuyerSource, Campaign, IBuyer } from '../models';
import {
  normalizeCompanyName,
  normalizeDomain,
  normalizeEmail,
  sanitizeSpreadsheetCell,
} from '../utils/sanitize';
import { findDuplicateBuyers, upsertCompanyForBuyer } from './dedupService';
import { normalizePhoneNumber } from './phoneService';
import { calculateLeadScore } from './leadScoringService';
import { generateRandomToken } from '../config/crypto';

export interface ParsedImportPreview {
  headers: string[];
  rows: Record<string, string>[];
  totalRows: number;
  suggestedMapping: Record<string, string>;
}

const TARGET_FIELD_ALIASES: Record<string, string[]> = {
  companyName: ['company name', 'company', 'organization', 'business name', 'account'],
  contactName: ['contact name', 'contact', 'full name', 'name', 'person'],
  designation: ['designation', 'title', 'job title', 'role', 'position'],
  email: ['email', 'business email', 'e-mail', 'work email', 'email address'],
  phone: ['phone', 'telephone', 'phone number', 'mobile', 'contact number'],
  website: ['website', 'url', 'domain', 'company website', 'web'],
  country: ['country', 'nation'],
  state: ['state', 'province', 'region'],
  city: ['city', 'town'],
  address: ['address', 'street', 'location'],
  postalCode: ['postal code', 'zip', 'zip code', 'postcode'],
  industry: ['industry', 'sector', 'vertical'],
  buyerType: ['buyer type', 'buyer category', 'category', 'type'],
  relevantProducts: ['product', 'products', 'relevant products', 'service'],
  linkedinUrl: ['linkedin', 'linkedin url'],
  sourceUrl: ['source url', 'source link', 'reference url'],
  researchSource: ['research source', 'source', 'data source'],
  notes: ['notes', 'note', 'comments'],
};

function suggestField(header: string): string {
  const norm = header.trim().toLowerCase();
  for (const [field, aliases] of Object.entries(TARGET_FIELD_ALIASES)) {
    if (norm === field.toLowerCase() || aliases.includes(norm)) {
      return field;
    }
  }
  return '';
}

export async function generateImportTemplateBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Global Buyer Finder AI';

  const sheet = workbook.addWorksheet('Buyers Template');
  sheet.columns = [
    { header: 'Company Name*', key: 'companyName', width: 28 },
    { header: 'Contact Name', key: 'contactName', width: 22 },
    { header: 'Designation', key: 'designation', width: 22 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Phone', key: 'phone', width: 20 },
    { header: 'Website', key: 'website', width: 28 },
    { header: 'Country', key: 'country', width: 18 },
    { header: 'State', key: 'state', width: 16 },
    { header: 'City', key: 'city', width: 16 },
    { header: 'Postal Code', key: 'postalCode', width: 14 },
    { header: 'Industry', key: 'industry', width: 20 },
    { header: 'Buyer Type', key: 'buyerType', width: 20 },
    { header: 'Relevant Products', key: 'relevantProducts', width: 24 },
    { header: 'LinkedIn URL', key: 'linkedinUrl', width: 28 },
    { header: 'Research Source', key: 'researchSource', width: 22 },
    { header: 'Source URL', key: 'sourceUrl', width: 28 },
    { header: 'Notes', key: 'notes', width: 32 },
  ];

  sheet.getRow(1).font = { bold: true };
  sheet.addRow({
    companyName: 'Example Wellness Imports LLC',
    contactName: 'Alex Morgan',
    designation: 'Purchasing Manager',
    email: 'purchasing@example-wellness.com',
    phone: '+1 713 555 0192',
    website: 'https://example-wellness.com',
    country: 'United States',
    state: 'Texas',
    city: 'Houston',
    postalCode: '77002',
    industry: 'Wellness & Retail',
    buyerType: 'Wellness store',
    relevantProducts: 'Singing Bowls',
    linkedinUrl: 'https://linkedin.com/company/example-wellness',
    researchSource: 'Google Maps',
    sourceUrl: 'https://example-wellness.com/about',
    notes: 'Sample template row — replace with real researched B2B buyers',
  });

  const guide = workbook.addWorksheet('Field Guide');
  guide.columns = [
    { header: 'Field', key: 'field', width: 22 },
    { header: 'Required', key: 'req', width: 12 },
    { header: 'Notes', key: 'notes', width: 64 },
  ];
  guide.getRow(1).font = { bold: true };
  guide.addRow({
    field: 'Company Name*',
    req: 'Yes',
    notes: 'Legal or trading name of the buyer company.',
  });
  guide.addRow({
    field: 'Buyer Type',
    req: 'No',
    notes: `Allowed values: ${BUYER_CATEGORIES.join(', ')}`,
  });
  guide.addRow({
    field: 'Formula Safety',
    req: 'Info',
    notes: 'Values starting with =, +, -, @ are automatically neutralized against spreadsheet injection.',
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function parseImportFileOrText(params: {
  buffer?: Buffer;
  filename?: string;
  pastedText?: string;
}): Promise<ParsedImportPreview> {
  let headers: string[] = [];
  let rows: Record<string, string>[] = [];

  if (params.pastedText) {
    const parsed = Papa.parse<Record<string, string>>(params.pastedText.trim(), {
      header: true,
      skipEmptyLines: true,
      delimiter: params.pastedText.includes('\t') ? '\t' : undefined,
    });
    headers = parsed.meta.fields || [];
    rows = parsed.data.map((r) => {
      const clean: Record<string, string> = {};
      for (const h of headers) clean[h] = String(r[h] ?? '').trim();
      return clean;
    });
  } else if (params.buffer && params.filename?.toLowerCase().endsWith('.xlsx')) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(params.buffer as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (sheet && sheet.rowCount > 0) {
      const headerRow = sheet.getRow(1);
      const colIndexes: number[] = [];
      headerRow.eachCell((cell, colNumber) => {
        const text = String(cell.value ?? '').replace(/\*$/, '').trim();
        if (text) {
          headers.push(text);
          colIndexes.push(colNumber);
        }
      });

      for (let r = 2; r <= sheet.rowCount; r++) {
        const row = sheet.getRow(r);
        const obj: Record<string, string> = {};
        let hasAny = false;
        colIndexes.forEach((colIdx, idx) => {
          const val = row.getCell(colIdx).text?.trim() || '';
          if (val) hasAny = true;
          obj[headers[idx]] = val;
        });
        if (hasAny) rows.push(obj);
      }
    }
  } else if (params.buffer) {
    const text = params.buffer.toString('utf8');
    const parsed = Papa.parse<Record<string, string>>(text.trim(), {
      header: true,
      skipEmptyLines: true,
    });
    headers = parsed.meta.fields || [];
    rows = parsed.data.map((r) => {
      const clean: Record<string, string> = {};
      for (const h of headers) clean[h] = String(r[h] ?? '').trim();
      return clean;
    });
  }

  const suggestedMapping: Record<string, string> = {};
  for (const h of headers) {
    const cleanHeader = h.replace(/\*$/, '').trim();
    suggestedMapping[h] = suggestField(cleanHeader);
  }

  return {
    headers,
    rows: rows.slice(0, 500),
    totalRows: rows.length,
    suggestedMapping,
  };
}

export interface ImportReport {
  totalProcessed: number;
  successful: number;
  skipped: number;
  duplicate: number;
  failed: number;
  errors: { row: number; companyName?: string; reason: string }[];
  duplicateDetails: { row: number; companyName: string; existingBuyerId: string; matchType: string }[];
  createdBuyerIds: string[];
}

export async function executeMappedImport(params: {
  organizationId: string;
  userId: string;
  userName: string;
  rows: Record<string, string>[];
  columnMapping: Record<string, string>;
  productId?: string;
  assignedTo?: string;
  defaultDataProvider?: string;
  defaultResearchSource?: string;
  skipDuplicates?: boolean;
}): Promise<ImportReport> {
  const report: ImportReport = {
    totalProcessed: params.rows.length,
    successful: 0,
    skipped: 0,
    duplicate: 0,
    failed: 0,
    errors: [],
    duplicateDetails: [],
    createdBuyerIds: [],
  };

  for (let i = 0; i < params.rows.length; i++) {
    const rawRow = params.rows[i];
    const rowNumber = i + 1;

    try {
      const mapped: Record<string, string> = {};
      for (const [sourceCol, targetField] of Object.entries(params.columnMapping)) {
        if (!targetField) continue;
        const val = rawRow[sourceCol];
        if (val !== undefined && val !== '') {
          mapped[targetField] = sanitizeSpreadsheetCell(val).replace(/^'/, '');
        }
      }

      const companyName = (mapped.companyName || '').trim();
      if (!companyName) {
        report.failed++;
        report.errors.push({ row: rowNumber, reason: 'Missing required Company Name' });
        continue;
      }

      const email = normalizeEmail(mapped.email);
      if (mapped.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mapped.email.trim())) {
        report.failed++;
        report.errors.push({
          row: rowNumber,
          companyName,
          reason: `Invalid email format: ${mapped.email}`,
        });
        continue;
      }

      const dupMatches = await findDuplicateBuyers(params.organizationId, {
        companyName,
        contactName: mapped.contactName,
        email,
        phone: mapped.phone,
        website: mapped.website,
        country: mapped.country,
        city: mapped.city,
      });

      if (dupMatches.length > 0 && params.skipDuplicates !== false) {
        report.duplicate++;
        report.skipped++;
        report.duplicateDetails.push({
          row: rowNumber,
          companyName,
          existingBuyerId: dupMatches[0].buyer._id.toString(),
          matchType: dupMatches[0].matchType,
        });
        continue;
      }

      const phoneNorm = normalizePhoneNumber(mapped.phone, mapped.country);
      const buyerType = BUYER_CATEGORIES.includes(mapped.buyerType as BuyerCategory)
        ? (mapped.buyerType as BuyerCategory)
        : 'Unknown';
      const leadStatus: LeadStatus = LEAD_STATUSES.includes(mapped.leadStatus as LeadStatus)
        ? (mapped.leadStatus as LeadStatus)
        : 'New';

      const company = await upsertCompanyForBuyer(params.organizationId, {
        companyName,
        website: mapped.website,
        industry: mapped.industry,
        country: mapped.country,
        state: mapped.state,
        city: mapped.city,
        address: mapped.address,
        postalCode: mapped.postalCode,
        linkedinUrl: mapped.linkedinUrl,
      });

      const relevantProducts = mapped.relevantProducts
        ? mapped.relevantProducts.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

      const scoreRes = calculateLeadScore({
        companyName,
        buyerType,
        website: mapped.website,
        email,
        emailStatus: 'Not verified',
        phone: phoneNorm.normalizedPhone || mapped.phone,
        phoneValid: phoneNorm.isValidFormat,
        country: mapped.country,
        city: mapped.city,
        address: mapped.address,
        linkedinUrl: mapped.linkedinUrl,
        relevantProducts,
      });

      const buyerCode = `BUY-${Date.now().toString(36).toUpperCase()}-${generateRandomToken(2).toUpperCase()}`;
      const buyer = await Buyer.create({
        organizationId: params.organizationId,
        companyId: company._id,
        productId: params.productId || undefined,
        assignedTo: params.assignedTo || undefined,
        createdBy: params.userId,
        buyerCode,
        companyName,
        normalizedCompanyName: normalizeCompanyName(companyName) || companyName.toLowerCase(),
        contactName: mapped.contactName || undefined,
        designation: mapped.designation || undefined,
        industry: mapped.industry || undefined,
        buyerType,
        website: mapped.website || undefined,
        normalizedDomain: normalizeDomain(mapped.website),
        email,
        normalizedEmail: email,
        emailStatus: 'Not verified',
        phone: mapped.phone || undefined,
        normalizedPhone: phoneNorm.normalizedPhone,
        phoneExtension: phoneNorm.extension,
        phoneCountry: phoneNorm.country,
        phoneValid: mapped.phone ? phoneNorm.isValidFormat : undefined,
        country: mapped.country || undefined,
        state: mapped.state || undefined,
        city: mapped.city || undefined,
        address: mapped.address || undefined,
        postalCode: mapped.postalCode || undefined,
        relevantProducts,
        linkedinUrl: mapped.linkedinUrl || undefined,
        sourceUrl: mapped.sourceUrl || undefined,
        dataProvider: params.defaultDataProvider || 'excel_import',
        researchSource: mapped.researchSource || params.defaultResearchSource || 'Spreadsheet Import',
        leadScore: scoreRes.leadScore,
        priority: scoreRes.priority,
        scoreBreakdown: scoreRes.breakdown,
        leadStatus,
        notes: mapped.notes
          ? [
              {
                authorId: params.userId,
                authorName: params.userName,
                content: mapped.notes,
                createdAt: new Date(),
              },
            ]
          : [],
      });

      await BuyerSource.create({
        organizationId: params.organizationId,
        buyerId: buyer._id,
        dataProvider: params.defaultDataProvider || 'excel_import',
        researchSource: mapped.researchSource || params.defaultResearchSource || 'Spreadsheet Import',
        sourceUrl: mapped.sourceUrl,
        collectedBy: params.userId,
      });

      report.successful++;
      report.createdBuyerIds.push(buyer._id.toString());
    } catch (err) {
      report.failed++;
      report.errors.push({
        row: rowNumber,
        reason: err instanceof Error ? err.message : 'Row import failed',
      });
    }
  }

  return report;
}

function mapBuyerToExportRow(buyer: IBuyer & { productId?: { name?: string } }) {
  return {
    buyerId: sanitizeSpreadsheetCell(buyer.buyerCode),
    companyName: sanitizeSpreadsheetCell(buyer.companyName),
    contactName: sanitizeSpreadsheetCell(buyer.contactName || 'Not Available'),
    designation: sanitizeSpreadsheetCell(buyer.designation || 'Not Available'),
    email: sanitizeSpreadsheetCell(buyer.email || 'Not Available'),
    emailStatus: sanitizeSpreadsheetCell(buyer.emailStatus),
    phone: sanitizeSpreadsheetCell(buyer.normalizedPhone || buyer.phone || 'Not Available'),
    website: sanitizeSpreadsheetCell(buyer.website || 'Not Available'),
    country: sanitizeSpreadsheetCell(buyer.country || 'Not Available'),
    state: sanitizeSpreadsheetCell(buyer.state || ''),
    city: sanitizeSpreadsheetCell(buyer.city || ''),
    industry: sanitizeSpreadsheetCell(buyer.industry || ''),
    buyerType: sanitizeSpreadsheetCell(buyer.buyerType),
    productName: sanitizeSpreadsheetCell(
      (buyer.productId as unknown as { name?: string })?.name ||
        buyer.relevantProducts?.join(', ') ||
        ''
    ),
    leadScore: buyer.leadScore ?? 0,
    priority: sanitizeSpreadsheetCell(buyer.priority),
    leadStatus: sanitizeSpreadsheetCell(buyer.leadStatus),
    sourceUrl: sanitizeSpreadsheetCell(buyer.sourceUrl || ''),
    createdAt: buyer.createdAt ? new Date(buyer.createdAt).toISOString().split('T')[0] : '',
    lastVerifiedAt: buyer.lastVerifiedAt
      ? new Date(buyer.lastVerifiedAt).toISOString().split('T')[0]
      : 'Not verified',
    notes: sanitizeSpreadsheetCell(
      (buyer.notes || []).map((n) => n.content).join(' | ').slice(0, 500)
    ),
  };
}

export async function exportBuyersWorkbook(params: {
  organizationId: string;
  buyers: (IBuyer & { productId?: { name?: string } })[];
  columns?: string[];
  format: 'xlsx' | 'csv';
}): Promise<{ buffer: Buffer; mimeType: string; extension: string }> {
  const selectedColumns = params.columns?.length
    ? BUYER_EXPORT_COLUMNS.filter((c) => params.columns!.includes(c.key))
    : [...BUYER_EXPORT_COLUMNS];

  const rows = params.buyers.map(mapBuyerToExportRow);

  if (params.format === 'csv') {
    const csvRows = rows.map((r) => {
      const obj: Record<string, unknown> = {};
      for (const col of selectedColumns) {
        obj[col.label] = r[col.key as keyof typeof r];
      }
      return obj;
    });
    const csvString = Papa.unparse(csvRows);
    return {
      buffer: Buffer.from(csvString, 'utf8'),
      mimeType: 'text/csv; charset=utf-8',
      extension: 'csv',
    };
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Global Buyer Finder AI';

  // Worksheet 1: Buyers
  const buyerSheet = workbook.addWorksheet('Buyers');
  buyerSheet.columns = selectedColumns.map((col) => ({
    header: col.label,
    key: col.key,
    width: 22,
  }));
  buyerSheet.getRow(1).font = { bold: true };
  rows.forEach((r) => buyerSheet.addRow(r));

  // Worksheet 2: Validation Report
  const validationSheet = workbook.addWorksheet('Validation Report');
  validationSheet.columns = [
    { header: 'Buyer ID', key: 'buyerId', width: 20 },
    { header: 'Company Name', key: 'companyName', width: 26 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Email Status', key: 'emailStatus', width: 16 },
    { header: 'Validation Reason', key: 'reason', width: 42 },
    { header: 'Last Verified', key: 'lastVerified', width: 16 },
  ];
  validationSheet.getRow(1).font = { bold: true };
  params.buyers.forEach((b) => {
    validationSheet.addRow({
      buyerId: sanitizeSpreadsheetCell(b.buyerCode),
      companyName: sanitizeSpreadsheetCell(b.companyName),
      email: sanitizeSpreadsheetCell(b.email || ''),
      emailStatus: sanitizeSpreadsheetCell(b.emailStatus),
      reason: sanitizeSpreadsheetCell(b.emailValidationReason || ''),
      lastVerified: b.lastVerifiedAt ? new Date(b.lastVerifiedAt).toISOString() : '',
    });
  });

  // Worksheet 3: Campaign Performance
  const campaigns = await Campaign.find({ organizationId: params.organizationId })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  const campaignSheet = workbook.addWorksheet('Campaign Performance');
  campaignSheet.columns = [
    { header: 'Campaign Name', key: 'name', width: 28 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Total Recipients', key: 'total', width: 16 },
    { header: 'Sent', key: 'sent', width: 12 },
    { header: 'Bounced', key: 'bounced', width: 12 },
    { header: 'Replied', key: 'replied', width: 12 },
    { header: 'Unsubscribed', key: 'unsub', width: 14 },
  ];
  campaignSheet.getRow(1).font = { bold: true };
  campaigns.forEach((c) => {
    campaignSheet.addRow({
      name: sanitizeSpreadsheetCell(c.name),
      status: c.status,
      total: c.metrics.totalRecipients,
      sent: c.metrics.sent,
      bounced: c.metrics.bounced,
      replied: c.metrics.replied,
      unsub: c.metrics.unsubscribed,
    });
  });

  // Worksheet 4: Summary Statistics
  const summarySheet = workbook.addWorksheet('Summary Statistics');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 32 },
    { header: 'Value', key: 'value', width: 18 },
  ];
  summarySheet.getRow(1).font = { bold: true };
  const verifiedCount = params.buyers.filter((b) => b.emailStatus === 'Validated').length;
  const hotCount = params.buyers.filter((b) => b.priority === 'Hot lead').length;
  const demoCount = params.buyers.filter((b) => b.isDemo).length;
  summarySheet.addRows([
    { metric: 'Total Exported Buyers', value: params.buyers.length },
    { metric: 'Validated Emails', value: verifiedCount },
    { metric: 'Hot Leads (80-100)', value: hotCount },
    { metric: 'Demo Records Included', value: demoCount },
    { metric: 'Live Records Included', value: params.buyers.length - demoCount },
    { metric: 'Exported At (UTC)', value: new Date().toISOString() },
  ]);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extension: 'xlsx',
  };
}
