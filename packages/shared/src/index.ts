export const USER_ROLES = [
  'super_admin',
  'org_admin',
  'bd_manager',
  'research_exec',
  'sales_exec',
  'viewer',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  org_admin: 'Organization Admin',
  bd_manager: 'Business Development Manager',
  research_exec: 'Research Executive',
  sales_exec: 'Sales Executive',
  viewer: 'Read-only Viewer',
};

export const PERMISSIONS = [
  'buyers:read',
  'buyers:write',
  'buyers:delete',
  'buyers:import',
  'buyers:export',
  'buyers:merge',
  'products:read',
  'products:write',
  'products:delete',
  'search:run',
  'verification:run',
  'ai:run',
  'campaigns:read',
  'campaigns:write',
  'campaigns:approve',
  'campaigns:send',
  'files:read',
  'files:write',
  'files:delete',
  'integrations:manage',
  'analytics:read',
  'team:manage',
  'admin:org',
  'admin:super',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  super_admin: [...PERMISSIONS],
  org_admin: PERMISSIONS.filter((p) => p !== 'admin:super'),
  bd_manager: [
    'buyers:read',
    'buyers:write',
    'buyers:import',
    'buyers:export',
    'buyers:merge',
    'products:read',
    'products:write',
    'search:run',
    'verification:run',
    'ai:run',
    'campaigns:read',
    'campaigns:write',
    'campaigns:approve',
    'campaigns:send',
    'files:read',
    'files:write',
    'analytics:read',
  ],
  research_exec: [
    'buyers:read',
    'buyers:write',
    'buyers:import',
    'buyers:export',
    'buyers:merge',
    'products:read',
    'search:run',
    'verification:run',
    'ai:run',
    'files:read',
    'analytics:read',
  ],
  sales_exec: [
    'buyers:read',
    'buyers:write',
    'buyers:export',
    'products:read',
    'ai:run',
    'campaigns:read',
    'campaigns:write',
    'campaigns:send',
    'files:read',
    'analytics:read',
  ],
  viewer: [
    'buyers:read',
    'products:read',
    'campaigns:read',
    'files:read',
    'analytics:read',
  ],
};

export const BUYER_CATEGORIES = [
  'Importer',
  'Wholesaler',
  'Retailer',
  'Distributor',
  'Manufacturer',
  'Wellness store',
  'Home decor showroom',
  'E-commerce company',
  'Recruitment agency',
  'Staffing company',
  'Direct client',
  'Managed service provider',
  'Individual buyer',
  'Unknown',
] as const;

export type BuyerCategory = (typeof BUYER_CATEGORIES)[number];

export const LEAD_STATUSES = [
  'New',
  'Researching',
  'Needs Verification',
  'Verified',
  'Qualified',
  'Contacted',
  'Replied',
  'Interested',
  'Meeting Scheduled',
  'Negotiation',
  'Converted',
  'Not Interested',
  'Unsubscribed',
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const EMAIL_VALIDATION_STATUSES = [
  'Validated',
  'Invalid',
  'Risky',
  'Catch-all',
  'Unknown',
  'Not verified',
] as const;

export type EmailValidationStatus = (typeof EMAIL_VALIDATION_STATUSES)[number];

export const LEAD_PRIORITIES = [
  'Hot lead',
  'Warm lead',
  'Cold lead',
  'Low-priority lead',
] as const;

export type LeadPriority = (typeof LEAD_PRIORITIES)[number];

export interface ScoringWeights {
  productRelevance: number;
  buyerCategoryMatch: number;
  verifiedContact: number;
  targetCountryMatch: number;
  companyCredibility: number;
  purchasingEvidence: number;
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  productRelevance: 30,
  buyerCategoryMatch: 20,
  verifiedContact: 20,
  targetCountryMatch: 10,
  companyCredibility: 10,
  purchasingEvidence: 10,
};

export const EMAIL_TEMPLATE_TYPES = [
  'First introduction email',
  'Wholesale business inquiry',
  'Product catalogue introduction',
  'Recruitment service introduction',
  'Partnership proposal',
  'First follow-up',
  'Final follow-up',
  'Meeting invitation',
  'Reply assistance',
] as const;

export type EmailTemplateType = (typeof EMAIL_TEMPLATE_TYPES)[number];

export const DATA_PROVIDERS = [
  'google_places',
  'google_cse',
  'apollo',
  'hunter',
  'manual',
  'excel_import',
  'csv_import',
  'website_extractor',
  'trade_directory',
] as const;

export type DataProviderType = (typeof DATA_PROVIDERS)[number];

export const RESEARCH_SOURCES = [
  'Google Search',
  'Google Maps',
  'LinkedIn manual research',
  'Facebook business pages',
  'Company websites',
  'Business directories',
  'Trade show exhibitor directories',
  'Chamber of Commerce directories',
  'B2B marketplaces',
  'Import-export research platforms',
  'Authorized API Provider',
  'Spreadsheet Import',
] as const;

export const BUYER_EXPORT_COLUMNS = [
  { key: 'buyerId', label: 'Buyer ID' },
  { key: 'companyName', label: 'Company Name' },
  { key: 'contactName', label: 'Contact Name' },
  { key: 'designation', label: 'Designation' },
  { key: 'email', label: 'Email' },
  { key: 'emailStatus', label: 'Email Status' },
  { key: 'phone', label: 'Phone' },
  { key: 'website', label: 'Website' },
  { key: 'country', label: 'Country' },
  { key: 'state', label: 'State' },
  { key: 'city', label: 'City' },
  { key: 'industry', label: 'Industry' },
  { key: 'buyerType', label: 'Buyer Type' },
  { key: 'productName', label: 'Product' },
  { key: 'leadScore', label: 'Lead Score' },
  { key: 'priority', label: 'Priority' },
  { key: 'leadStatus', label: 'Lead Status' },
  { key: 'sourceUrl', label: 'Source URL' },
  { key: 'createdAt', label: 'Created Date' },
  { key: 'lastVerifiedAt', label: 'Last Verified Date' },
  { key: 'notes', label: 'Notes' },
] as const;

export const COUNTRY_LOCATIONS: Record<string, Record<string, string[]>> = {
  'United States': {
    Texas: ['Houston', 'Austin', 'Dallas', 'San Antonio'],
    California: ['Los Angeles', 'San Francisco', 'San Diego', 'San Jose'],
    'New York': ['New York City', 'Buffalo', 'Rochester'],
    Florida: ['Miami', 'Orlando', 'Tampa'],
    Illinois: ['Chicago', 'Naperville'],
  },
  'United Kingdom': {
    England: ['London', 'Manchester', 'Birmingham', 'Bristol'],
    Scotland: ['Edinburgh', 'Glasgow'],
  },
  Germany: {
    Bavaria: ['Munich', 'Nuremberg'],
    Berlin: ['Berlin'],
    Hesse: ['Frankfurt'],
    Hamburg: ['Hamburg'],
  },
  Canada: {
    Ontario: ['Toronto', 'Ottawa', 'Mississauga'],
    'British Columbia': ['Vancouver', 'Victoria'],
    Quebec: ['Montreal', 'Quebec City'],
  },
  Australia: {
    'New South Wales': ['Sydney', 'Newcastle'],
    Victoria: ['Melbourne', 'Geelong'],
    Queensland: ['Brisbane', 'Gold Coast'],
  },
  'United Arab Emirates': {
    Dubai: ['Dubai'],
    'Abu Dhabi': ['Abu Dhabi'],
  },
  India: {
    Maharashtra: ['Mumbai', 'Pune'],
    Karnataka: ['Bengaluru'],
    Delhi: ['New Delhi'],
    Gujarat: ['Ahmedabad', 'Surat'],
  },
  Singapore: {
    Singapore: ['Singapore'],
  },
  Netherlands: {
    'North Holland': ['Amsterdam'],
    'South Holland': ['Rotterdam', 'The Hague'],
  },
  France: {
    'Ile-de-France': ['Paris'],
    'Auvergne-Rhone-Alpes': ['Lyon'],
  },
};
