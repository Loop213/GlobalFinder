'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BUYER_CATEGORIES,
  COUNTRY_LOCATIONS,
  EMAIL_VALIDATION_STATUSES,
  LEAD_PRIORITIES,
  LEAD_STATUSES,
} from '@gbf/shared';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ModalDialog } from '@/components/ui/Dialog';
import { apiDownload, apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { ArrowUpRight, Download, Filter, RefreshCw, Search } from 'lucide-react';

interface DashboardData {
  dataComposition: { totalBuyers: number; demoBuyers: number; liveBuyers: number };
  summaryCards: {
    totalBuyersDiscovered: number;
    verifiedBusinessEmails: number;
    invalidEmails: number;
    unverifiedEmails: number;
    qualifiedBuyers: number;
    highPriorityLeads: number;
    duplicateRecordsPrevented: number;
    emailsSent: number;
    emailsBounced: number;
    repliesReceived: number;
    interestedBuyers: number;
    activeCampaigns: number;
    convertedClients: number;
  };
  charts: {
    countryDistribution: { country: string; count: number }[];
    categoryDistribution: { category: string; count: number }[];
    monthlyLeadGeneration: { month: string; leads: number; verified: number }[];
    emailCampaignPerformance: { name: string; sent: number; replied: number; bounced: number }[];
    leadConversionFunnel: { stage: string; count: number }[];
    apiUsageAndCost: { provider: string; calls: number; credits: number; costUsd: number }[];
  };
  recentActivities: {
    _id: string;
    title: string;
    description?: string;
    type: string;
    buyerId?: string;
    campaignId?: string;
    isDemo?: boolean;
    createdAt: string;
  }[];
}

type CardKey = keyof DashboardData['summaryCards'] | 'chart_drilldown';

interface CardMeta {
  key: CardKey;
  label: string;
  kind: 'buyers' | 'duplicates' | 'emails' | 'campaigns' | 'api_usage';
  description: string;
  defaultFilters: {
    country?: string;
    buyerType?: string;
    emailStatus?: string;
    leadStatus?: string;
    priority?: string;
    emailHistoryStatus?: string;
    campaignStatus?: string;
    campaignSearch?: string;
    provider?: string;
    startDate?: string;
    endDate?: string;
  };
  fullPageHref: string;
}

const CARD_CONFIGS: CardMeta[] = [
  {
    key: 'totalBuyersDiscovered',
    label: 'Total Buyers Discovered',
    kind: 'buyers',
    description: 'All active buyer records in your organization database',
    defaultFilters: {},
    fullPageHref: '/buyers',
  },
  {
    key: 'verifiedBusinessEmails',
    label: 'Verified Business Emails',
    kind: 'buyers',
    description: 'Buyers whose email passed validation checks',
    defaultFilters: { emailStatus: 'Validated' },
    fullPageHref: '/buyers?emailStatus=Validated',
  },
  {
    key: 'invalidEmails',
    label: 'Invalid Emails',
    kind: 'buyers',
    description: 'Buyers with invalid, disposable, or bounced emails (excluded from sends)',
    defaultFilters: { emailStatus: 'Invalid' },
    fullPageHref: '/buyers?emailStatus=Invalid',
  },
  {
    key: 'unverifiedEmails',
    label: 'Unverified Emails',
    kind: 'buyers',
    description: 'Buyers whose emails are Not verified or Unknown',
    defaultFilters: { emailStatus: 'Not verified,Unknown' },
    fullPageHref: '/buyers?emailStatus=Not%20verified,Unknown',
  },
  {
    key: 'qualifiedBuyers',
    label: 'Qualified Buyers',
    kind: 'buyers',
    description: 'Buyers in Qualified, Contacted, Replied, Interested, Meeting, Negotiation, or Converted stages',
    defaultFilters: {
      leadStatus:
        'Qualified,Contacted,Replied,Interested,Meeting Scheduled,Negotiation,Converted',
    },
    fullPageHref:
      '/buyers?leadStatus=Qualified,Contacted,Replied,Interested,Meeting%20Scheduled,Negotiation,Converted',
  },
  {
    key: 'highPriorityLeads',
    label: 'High-Priority Leads',
    kind: 'buyers',
    description: 'Hot leads scoring 80–100 on prospect relevance',
    defaultFilters: { priority: 'Hot lead' },
    fullPageHref: '/buyers?priority=Hot%20lead',
  },
  {
    key: 'duplicateRecordsPrevented',
    label: 'Duplicates Prevented',
    kind: 'duplicates',
    description: 'Merged duplicate buyer profiles and duplicates flagged during discovery runs',
    defaultFilters: {},
    fullPageHref: '/buyers',
  },
  {
    key: 'emailsSent',
    label: 'Emails Sent',
    kind: 'emails',
    description: 'Outreach messages sent via Gmail integration',
    defaultFilters: { emailHistoryStatus: 'sent,replied,bounced' },
    fullPageHref: '/campaign-reports',
  },
  {
    key: 'emailsBounced',
    label: 'Emails Bounced',
    kind: 'emails',
    description: 'Emails that bounced and were automatically suppressed',
    defaultFilters: { emailHistoryStatus: 'bounced' },
    fullPageHref: '/campaign-reports',
  },
  {
    key: 'repliesReceived',
    label: 'Replies Received',
    kind: 'emails',
    description: 'Outreach threads where the recipient replied',
    defaultFilters: { emailHistoryStatus: 'replied' },
    fullPageHref: '/campaign-reports',
  },
  {
    key: 'interestedBuyers',
    label: 'Interested Buyers',
    kind: 'buyers',
    description: 'Buyers in Interested, Meeting Scheduled, or Negotiation stages',
    defaultFilters: { leadStatus: 'Interested,Meeting Scheduled,Negotiation' },
    fullPageHref: '/buyers?leadStatus=Interested,Meeting%20Scheduled,Negotiation',
  },
  {
    key: 'activeCampaigns',
    label: 'Active Campaigns',
    kind: 'campaigns',
    description: 'Currently running or scheduled outreach campaigns',
    defaultFilters: { campaignStatus: 'running,scheduled' },
    fullPageHref: '/campaigns',
  },
  {
    key: 'convertedClients',
    label: 'Converted Clients',
    kind: 'buyers',
    description: 'Buyers converted into active customers',
    defaultFilters: { leadStatus: 'Converted' },
    fullPageHref: '/buyers?leadStatus=Converted',
  },
];

interface ModalBuyerRow {
  _id: string;
  buyerCode: string;
  companyName: string;
  contactName?: string;
  email?: string;
  emailStatus: string;
  country?: string;
  city?: string;
  buyerType: string;
  leadScore: number;
  priority: string;
  leadStatus: string;
  isDemo?: boolean;
}

interface ModalEmailRow {
  _id: string;
  recipientEmail: string;
  subject: string;
  status: string;
  sentAt?: string;
  createdAt: string;
  buyerId?: { _id?: string; companyName?: string; country?: string };
}

interface ModalCampaignRow {
  _id: string;
  name: string;
  status: string;
  metrics: { totalRecipients: number; sent: number; replied: number; bounced: number };
  createdAt: string;
}

interface ModalDuplicatesPayload {
  mergedBuyers: {
    _id: string;
    buyerCode: string;
    companyName: string;
    email?: string;
    country?: string;
    mergedIntoId?: { _id?: string; companyName?: string; buyerCode?: string };
    updatedAt: string;
  }[];
  searchDuplicates: {
    _id: string;
    duplicateCount: number;
    totalFound: number;
    filters: { productName?: string; country?: string; city?: string };
    createdAt: string;
  }[];
}

interface ModalApiUsageRow {
  _id: string;
  providerKey: string;
  operation: string;
  creditsUsed: number;
  estimatedCostUsd: number;
  latencyMs: number;
  status: string;
  errorMessage?: string;
  createdAt: string;
}

const CHART_COLORS = ['#4f46e5', '#2563eb', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'hsl(var(--card))',
  borderColor: 'hsl(var(--border))',
  color: 'hsl(var(--card-foreground))',
  borderRadius: '0.5rem',
  fontSize: '12px',
  boxShadow: '0 10px 25px rgba(0, 0, 0, 0.35)',
};

const TOOLTIP_ITEM_STYLE: React.CSSProperties = {
  color: 'hsl(var(--card-foreground))',
};

const TOOLTIP_LABEL_STYLE: React.CSSProperties = {
  color: 'hsl(var(--card-foreground))',
  fontWeight: 600,
  marginBottom: '2px',
};

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [products, setProducts] = useState<{ _id: string; name: string }[]>([]);
  const [campaigns, setCampaigns] = useState<{ _id: string; name: string }[]>([]);
  const [teamMembers, setTeamMembers] = useState<{ _id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);

  const [country, setCountry] = useState('');
  const [productId, setProductId] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [teamMemberId, setTeamMemberId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [dataScope, setDataScope] = useState<'all' | 'live' | 'demo'>('all');

  // Interactive Card & Chart Drilldown + Filter Modal State
  const [selectedCard, setSelectedCard] = useState<CardMeta | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalSearch, setModalSearch] = useState('');
  const [modalCountry, setModalCountry] = useState('');
  const [modalBuyerType, setModalBuyerType] = useState('');
  const [modalEmailStatus, setModalEmailStatus] = useState('');
  const [modalLeadStatus, setModalLeadStatus] = useState('');
  const [modalPriority, setModalPriority] = useState('');
  const [modalProvider, setModalProvider] = useState('');
  const [modalApiStatus, setModalApiStatus] = useState('');
  const [modalStartDate, setModalStartDate] = useState('');
  const [modalEndDate, setModalEndDate] = useState('');
  const [modalBuyers, setModalBuyers] = useState<ModalBuyerRow[]>([]);
  const [modalEmails, setModalEmails] = useState<ModalEmailRow[]>([]);
  const [modalCampaigns, setModalCampaigns] = useState<ModalCampaignRow[]>([]);
  const [modalDuplicates, setModalDuplicates] = useState<ModalDuplicatesPayload | null>(null);
  const [modalApiLogs, setModalApiLogs] = useState<ModalApiUsageRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (country) qs.set('country', country);
      if (productId) qs.set('productId', productId);
      if (campaignId) qs.set('campaignId', campaignId);
      if (teamMemberId) qs.set('teamMemberId', teamMemberId);
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      if (dataScope !== 'all') qs.set('dataScope', dataScope);

      const [dashRes, prodRes, campRes, teamRes] = await Promise.all([
        apiRequest<DashboardData>(`/analytics/dashboard?${qs.toString()}`),
        apiRequest<{ _id: string; name: string }[]>('/products'),
        apiRequest<{ _id: string; name: string }[]>('/campaigns'),
        apiRequest<{ _id: string; name: string }[]>('/admin/team').catch(() => ({ data: [] })),
      ]);
      setData(dashRes.data);
      setProducts(prodRes.data);
      setCampaigns(campRes.data);
      setTeamMembers(teamRes.data);
    } finally {
      setLoading(false);
    }
  }, [country, productId, campaignId, teamMemberId, startDate, endDate, dataScope]);

  useEffect(() => {
    void load();
  }, [load]);

  const fetchModalDetails = useCallback(
    async (
      card: CardMeta,
      overrides?: {
        search?: string;
        country?: string;
        buyerType?: string;
        emailStatus?: string;
        leadStatus?: string;
        priority?: string;
        provider?: string;
        apiStatus?: string;
        startDate?: string;
        endDate?: string;
      }
    ) => {
      setModalLoading(true);
      const qSearch = overrides?.search ?? modalSearch;
      const qCountry = overrides?.country ?? modalCountry;
      const qBuyerType = overrides?.buyerType ?? modalBuyerType;
      const qEmailStatus = overrides?.emailStatus ?? modalEmailStatus;
      const qLeadStatus = overrides?.leadStatus ?? modalLeadStatus;
      const qPriority = overrides?.priority ?? modalPriority;
      const qProvider = overrides?.provider ?? modalProvider;
      const qApiStatus = overrides?.apiStatus ?? modalApiStatus;
      const qStartDate = overrides?.startDate ?? modalStartDate;
      const qEndDate = overrides?.endDate ?? modalEndDate;

      try {
        if (card.kind === 'buyers') {
          const qs = new URLSearchParams({ limit: '50' });
          if (qSearch) qs.set('search', qSearch);
          if (qCountry) qs.set('country', qCountry);
          if (qBuyerType) qs.set('buyerType', qBuyerType);
          if (qEmailStatus) qs.set('emailStatus', qEmailStatus);
          if (qLeadStatus) qs.set('leadStatus', qLeadStatus);
          if (qPriority) qs.set('priority', qPriority);
          if (productId) qs.set('productId', productId);
          if (teamMemberId) qs.set('teamMemberId', teamMemberId);
          if (qStartDate) qs.set('startDate', qStartDate);
          if (qEndDate) qs.set('endDate', qEndDate);
          if (dataScope === 'demo') qs.set('isDemo', 'true');
          if (dataScope === 'live') qs.set('isDemo', 'false');

          const { data: rows } = await apiRequest<ModalBuyerRow[]>(`/buyers?${qs.toString()}`);
          setModalBuyers(rows);
        } else if (card.kind === 'duplicates') {
          const { data: dupData } = await apiRequest<ModalDuplicatesPayload>('/analytics/duplicates');
          setModalDuplicates(dupData);
        } else if (card.kind === 'emails') {
          const qs = new URLSearchParams();
          if (card.defaultFilters.emailHistoryStatus) {
            qs.set('status', card.defaultFilters.emailHistoryStatus);
          }
          if (qSearch) qs.set('search', qSearch);
          if (campaignId) qs.set('campaignId', campaignId);
          const { data: rows } = await apiRequest<ModalEmailRow[]>(
            `/campaigns/email-history?${qs.toString()}`
          );
          setModalEmails(rows);
        } else if (card.kind === 'campaigns') {
          const qs = new URLSearchParams();
          if (card.defaultFilters.campaignStatus) {
            qs.set('status', card.defaultFilters.campaignStatus);
          }
          if (qSearch) qs.set('search', qSearch);
          const { data: rows } = await apiRequest<ModalCampaignRow[]>(`/campaigns?${qs.toString()}`);
          setModalCampaigns(rows);
        } else if (card.kind === 'api_usage') {
          const qs = new URLSearchParams();
          if (qProvider) qs.set('provider', qProvider);
          if (qApiStatus) qs.set('status', qApiStatus);
          const { data: logs } = await apiRequest<ModalApiUsageRow[]>(
            `/analytics/api-usage?${qs.toString()}`
          );
          setModalApiLogs(logs);
        }
      } finally {
        setModalLoading(false);
      }
    },
    [
      modalSearch,
      modalCountry,
      modalBuyerType,
      modalEmailStatus,
      modalLeadStatus,
      modalPriority,
      modalProvider,
      modalApiStatus,
      modalStartDate,
      modalEndDate,
      productId,
      teamMemberId,
      dataScope,
      campaignId,
    ]
  );

  const openCardModal = (card: CardMeta) => {
    const initSearch = card.defaultFilters.campaignSearch || '';
    const initCountry = card.defaultFilters.country ?? country;
    const initBuyerType = card.defaultFilters.buyerType || '';
    const initEmailStatus = card.defaultFilters.emailStatus || '';
    const initLeadStatus = card.defaultFilters.leadStatus || '';
    const initPriority = card.defaultFilters.priority || '';
    const initProvider = card.defaultFilters.provider || '';
    const initApiStatus = '';
    const initStartDate = card.defaultFilters.startDate ?? startDate;
    const initEndDate = card.defaultFilters.endDate ?? endDate;

    setSelectedCard(card);
    setModalSearch(initSearch);
    setModalCountry(initCountry);
    setModalBuyerType(initBuyerType);
    setModalEmailStatus(initEmailStatus);
    setModalLeadStatus(initLeadStatus);
    setModalPriority(initPriority);
    setModalProvider(initProvider);
    setModalApiStatus(initApiStatus);
    setModalStartDate(initStartDate);
    setModalEndDate(initEndDate);

    void fetchModalDetails(card, {
      search: initSearch,
      country: initCountry,
      buyerType: initBuyerType,
      emailStatus: initEmailStatus,
      leadStatus: initLeadStatus,
      priority: initPriority,
      provider: initProvider,
      apiStatus: initApiStatus,
      startDate: initStartDate,
      endDate: initEndDate,
    });
  };

  useEffect(() => {
    if (!selectedCard) return;
    const t = setTimeout(() => {
      void fetchModalDetails(selectedCard);
    }, 180);
    return () => clearTimeout(t);
  }, [
    selectedCard,
    modalSearch,
    modalCountry,
    modalBuyerType,
    modalEmailStatus,
    modalLeadStatus,
    modalPriority,
    modalProvider,
    modalApiStatus,
    modalStartDate,
    modalEndDate,
    fetchModalDetails,
  ]);

  const handleExportReport = async () => {
    const blob = await apiDownload('/analytics/export');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'analytics-report.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetTopFilters = () => {
    setCountry('');
    setProductId('');
    setCampaignId('');
    setTeamMemberId('');
    setStartDate('');
    setEndDate('');
    setDataScope('all');
  };

  return (
    <AppShell
      title="Executive Dashboard"
      subtitle="Click any summary card to inspect records and filter details interactively"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button size="sm" onClick={() => void handleExportReport()}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export Excel
          </Button>
        </div>
      }
    >
      {/* Data provenance notice */}
      {data && data.dataComposition.demoBuyers > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Dataset Breakdown:</strong> {data.dataComposition.liveBuyers} live buyer record(s) and{' '}
            {data.dataComposition.demoBuyers} explicitly labeled <em>fictional demo record(s)</em>.
          </span>
          <Badge variant="warning">Demo data never represents real buyers</Badge>
        </div>
      )}

      {/* Dashboard Filters */}
      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
            <div>
              <label htmlFor="dash-scope" className="block text-xs font-medium mb-1">
                Data Scope
              </label>
              <select
                id="dash-scope"
                value={dataScope}
                onChange={(e) => setDataScope(e.target.value as 'all' | 'live' | 'demo')}
                className="w-full rounded-md border bg-background px-2.5 py-2 text-xs"
              >
                <option value="all">All Records (Live + Demo)</option>
                <option value="live">Live Records Only</option>
                <option value="demo">Demo Records Only</option>
              </select>
            </div>
            <div>
              <label htmlFor="dash-country" className="block text-xs font-medium mb-1">
                Country
              </label>
              <select
                id="dash-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full rounded-md border bg-background px-2.5 py-2 text-xs"
              >
                <option value="">All Countries</option>
                {Object.keys(COUNTRY_LOCATIONS).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dash-prod" className="block text-xs font-medium mb-1">
                Product / Service
              </label>
              <select
                id="dash-prod"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full rounded-md border bg-background px-2.5 py-2 text-xs"
              >
                <option value="">All Products</option>
                {products.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dash-team" className="block text-xs font-medium mb-1">
                Team Member
              </label>
              <select
                id="dash-team"
                value={teamMemberId}
                onChange={(e) => setTeamMemberId(e.target.value)}
                className="w-full rounded-md border bg-background px-2.5 py-2 text-xs"
              >
                <option value="">All Members</option>
                {teamMembers.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dash-camp" className="block text-xs font-medium mb-1">
                Campaign
              </label>
              <select
                id="dash-camp"
                value={campaignId}
                onChange={(e) => setCampaignId(e.target.value)}
                className="w-full rounded-md border bg-background px-2.5 py-2 text-xs"
              >
                <option value="">All Campaigns</option>
                {campaigns.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dash-start" className="block text-xs font-medium mb-1">
                From Date
              </label>
              <input
                id="dash-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-md border bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label htmlFor="dash-end" className="block text-xs font-medium mb-1">
                To Date
              </label>
              <input
                id="dash-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-md border bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
          {(country || productId || campaignId || teamMemberId || startDate || endDate || dataScope !== 'all') && (
            <div className="flex justify-end">
              <Button size="sm" variant="ghost" onClick={resetTopFilters}>
                Reset Dashboard Filters
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 13 Interactive Clickable Summary Cards */}
      {loading && !data ? (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 13 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-xl border bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          {CARD_CONFIGS.map((card) => {
            const val =
              card.key === 'chart_drilldown' ? 0 : (data?.summaryCards[card.key] ?? 0);
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => openCardModal(card)}
                className="group text-left rounded-xl border bg-card p-4 text-card-foreground shadow-sm transition-all hover:border-indigo-500 hover:shadow-md focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs text-muted-foreground group-hover:text-foreground transition-colors">
                    {card.label}
                  </span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100 group-hover:text-indigo-500 transition-all"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1.5 text-2xl font-bold tracking-tight">{val}</p>
                <p className="mt-1 text-[11px] text-indigo-600 dark:text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity">
                  Click to view &amp; filter →
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Charts (every chart & bar/slice is interactive) */}
      {data && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* 1. Country-Wise Buyer Distribution */}
          <Card className="transition-colors hover:border-indigo-500/50">
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle>Country-Wise Buyer Distribution</CardTitle>
                <CardDescription>Click any country bar to view &amp; filter buyers</CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  openCardModal({
                    key: 'chart_drilldown',
                    label: 'Country-Wise Buyer Distribution',
                    kind: 'buyers',
                    description: 'Inspect buyers grouped by international target markets',
                    defaultFilters: {},
                    fullPageHref: '/buyers',
                  })
                }
              >
                View Details
              </Button>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.countryDistribution}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="country" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={TOOLTIP_ITEM_STYLE}
                    labelStyle={TOOLTIP_LABEL_STYLE}
                  />
                  <Bar
                    dataKey="count"
                    fill="#4f46e5"
                    radius={[4, 4, 0, 0]}
                    className="cursor-pointer"
                    onClick={(entry: { country?: string }) => {
                      const c = entry?.country && entry.country !== 'Unspecified' ? entry.country : '';
                      openCardModal({
                        key: 'chart_drilldown',
                        label: `Buyers in ${entry?.country || 'All Countries'}`,
                        kind: 'buyers',
                        description: 'Filtered by clicked country bar',
                        defaultFilters: { country: c },
                        fullPageHref: c ? `/buyers?country=${encodeURIComponent(c)}` : '/buyers',
                      });
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 2. Buyer Category Distribution */}
          <Card className="transition-colors hover:border-indigo-500/50">
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle>Buyer Category Distribution</CardTitle>
                <CardDescription>Click any pie slice to view buyers in that category</CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  openCardModal({
                    key: 'chart_drilldown',
                    label: 'Buyer Category Distribution',
                    kind: 'buyers',
                    description: 'Filter buyers by B2B category classification',
                    defaultFilters: {},
                    fullPageHref: '/buyers',
                  })
                }
              >
                View Details
              </Button>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.charts.categoryDistribution}
                    dataKey="count"
                    nameKey="category"
                    cx="50%"
                    cy="42%"
                    outerRadius={68}
                    label
                    className="cursor-pointer"
                    onClick={(entry: { category?: string }) => {
                      const cat = entry?.category || '';
                      openCardModal({
                        key: 'chart_drilldown',
                        label: `${cat || 'All'} Buyers`,
                        kind: 'buyers',
                        description: `Buyers classified as ${cat}`,
                        defaultFilters: { buyerType: cat },
                        fullPageHref: cat ? `/buyers?buyerType=${encodeURIComponent(cat)}` : '/buyers',
                      });
                    }}
                  >
                    {data.charts.categoryDistribution.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={TOOLTIP_ITEM_STYLE}
                    labelStyle={TOOLTIP_LABEL_STYLE}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 3. Monthly Lead Generation */}
          <Card className="transition-colors hover:border-indigo-500/50">
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle>Monthly Lead Generation</CardTitle>
                <CardDescription>Click a month or View Details to inspect leads for that period</CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  openCardModal({
                    key: 'chart_drilldown',
                    label: 'Monthly Lead Generation',
                    kind: 'buyers',
                    description: 'Discovered leads & email verification status over time',
                    defaultFilters: {},
                    fullPageHref: '/buyers',
                  })
                }
              >
                View Details
              </Button>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={data.charts.monthlyLeadGeneration}
                  className="cursor-pointer"
                  onClick={(state: { activeLabel?: string }) => {
                    const month = state?.activeLabel;
                    if (!month || !/^\d{4}-\d{2}$/.test(month)) return;
                    const [yr, mo] = month.split('-').map(Number);
                    const sDate = new Date(Date.UTC(yr, mo - 1, 1)).toISOString().split('T')[0];
                    const eDate = new Date(Date.UTC(yr, mo, 0, 23, 59, 59))
                      .toISOString()
                      .split('T')[0];
                    openCardModal({
                      key: 'chart_drilldown',
                      label: `Leads Generated in ${month}`,
                      kind: 'buyers',
                      description: `Buyers discovered between ${sDate} and ${eDate}`,
                      defaultFilters: { startDate: sDate, endDate: eDate },
                      fullPageHref: '/buyers',
                    });
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={TOOLTIP_ITEM_STYLE}
                    labelStyle={TOOLTIP_LABEL_STYLE}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="leads" stroke="#4f46e5" strokeWidth={2} />
                  <Line type="monotone" dataKey="verified" stroke="#10b981" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 4. Email Campaign Performance */}
          <Card className="transition-colors hover:border-indigo-500/50">
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle>Email Campaign Performance</CardTitle>
                <CardDescription>Click any campaign bar to inspect campaign metrics</CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  openCardModal({
                    key: 'chart_drilldown',
                    label: 'Email Campaign Performance',
                    kind: 'campaigns',
                    description: 'Sent, replied, and bounced counts across outreach campaigns',
                    defaultFilters: {},
                    fullPageHref: '/campaign-reports',
                  })
                }
              >
                View Details
              </Button>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.charts.emailCampaignPerformance}
                  className="cursor-pointer"
                  onClick={(state: { activeLabel?: string }) => {
                    const campName = state?.activeLabel || '';
                    openCardModal({
                      key: 'chart_drilldown',
                      label: campName ? `Campaign: ${campName}` : 'Email Campaigns',
                      kind: 'campaigns',
                      description: 'Detailed outreach campaign status and recipient metrics',
                      defaultFilters: { campaignSearch: campName },
                      fullPageHref: '/campaigns',
                    });
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={TOOLTIP_ITEM_STYLE}
                    labelStyle={TOOLTIP_LABEL_STYLE}
                  />
                  <Legend />
                  <Bar dataKey="sent" fill="#2563eb" />
                  <Bar dataKey="replied" fill="#10b981" />
                  <Bar dataKey="bounced" fill="#ef4444" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 5. Lead Conversion Funnel */}
          <Card className="transition-colors hover:border-indigo-500/50">
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle>Lead Conversion Funnel</CardTitle>
                <CardDescription>Click any CRM stage bar to view buyers in that stage</CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  openCardModal({
                    key: 'chart_drilldown',
                    label: 'Lead Conversion Funnel',
                    kind: 'buyers',
                    description: 'Filter buyers by CRM pipeline stage',
                    defaultFilters: {},
                    fullPageHref: '/pipeline',
                  })
                }
              >
                View Details
              </Button>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.leadConversionFunnel} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="stage" width={120} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={TOOLTIP_ITEM_STYLE}
                    labelStyle={TOOLTIP_LABEL_STYLE}
                  />
                  <Bar
                    dataKey="count"
                    fill="#6366f1"
                    radius={[0, 4, 4, 0]}
                    className="cursor-pointer"
                    onClick={(entry: { stage?: string }) => {
                      const stage = entry?.stage || '';
                      openCardModal({
                        key: 'chart_drilldown',
                        label: `CRM Stage: ${stage || 'All'}`,
                        kind: 'buyers',
                        description: `Buyers currently in ${stage} stage`,
                        defaultFilters: { leadStatus: stage },
                        fullPageHref: stage
                          ? `/buyers?leadStatus=${encodeURIComponent(stage)}`
                          : '/buyers',
                      });
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 6. API Usage & Estimated Cost */}
          <Card className="transition-colors hover:border-indigo-500/50">
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle>API Usage &amp; Estimated Cost</CardTitle>
                <CardDescription>Click a provider bar or View Details to inspect API logs</CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  openCardModal({
                    key: 'chart_drilldown',
                    label: 'API Usage & Cost Logs',
                    kind: 'api_usage',
                    description: 'Credits, latency, and call status per authorized API provider',
                    defaultFilters: {},
                    fullPageHref: '/admin',
                  })
                }
              >
                View Details
              </Button>
            </CardHeader>
            <CardContent className="h-72">
              {data.charts.apiUsageAndCost.length === 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    openCardModal({
                      key: 'chart_drilldown',
                      label: 'API Usage & Cost Logs',
                      kind: 'api_usage',
                      description: 'Credits, latency, and call status per authorized API provider',
                      defaultFilters: {},
                      fullPageHref: '/admin',
                    })
                  }
                  className="h-full w-full flex flex-col items-center justify-center text-sm text-muted-foreground hover:text-foreground rounded-lg border border-dashed"
                >
                  <span>No external API calls recorded yet.</span>
                  <span className="text-xs text-indigo-600 mt-1">Click to inspect API logs →</span>
                </button>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.charts.apiUsageAndCost}
                    className="cursor-pointer"
                    onClick={(state: { activeLabel?: string }) => {
                      const prov = state?.activeLabel || '';
                      openCardModal({
                        key: 'chart_drilldown',
                        label: prov ? `API Logs: ${prov}` : 'API Usage & Cost Logs',
                        kind: 'api_usage',
                        description: 'Credits, latency, and status per API call',
                        defaultFilters: { provider: prov },
                        fullPageHref: '/admin',
                      });
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="provider" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={TOOLTIP_ITEM_STYLE}
                    labelStyle={TOOLTIP_LABEL_STYLE}
                  />
                    <Legend />
                    <Bar dataKey="credits" fill="#0ea5e9" />
                    <Bar dataKey="calls" fill="#8b5cf6" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Recent Activities */}
      {data && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Workspace Activities</CardTitle>
            <CardDescription>Audit-backed timeline of discovery, imports, and outreach</CardDescription>
          </CardHeader>
          <CardContent>
            {data.recentActivities.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recent activity yet.</p>
            ) : (
              <ul className="divide-y">
                {data.recentActivities.map((act) => (
                  <li key={act._id} className="py-2.5 flex items-start justify-between gap-4">
                    <div>
                      {act.buyerId ? (
                        <Link
                          href={`/buyers/${act.buyerId}`}
                          className="text-sm font-medium text-indigo-600 hover:underline"
                        >
                          {act.title}
                        </Link>
                      ) : (
                        <p className="text-sm font-medium">{act.title}</p>
                      )}
                      {act.description && (
                        <p className="text-xs text-muted-foreground">{act.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {act.isDemo && <Badge variant="warning">Demo</Badge>}
                      <span className="text-xs text-muted-foreground">{formatDate(act.createdAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Interactive Card Detail & Filter Modal */}
      <ModalDialog
        open={Boolean(selectedCard)}
        onClose={() => setSelectedCard(null)}
        title={selectedCard ? `${selectedCard.label} — Details & Filter` : 'Details'}
        description={selectedCard?.description}
        maxWidthClass="max-w-5xl"
      >
        {selectedCard && (
          <div className="space-y-4">
            {/* In-modal Interactive Filters */}
            <div className="rounded-lg border bg-muted/40 p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Filter className="h-3.5 w-3.5 text-indigo-600" />
                  Filter Records
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setModalSearch(selectedCard.defaultFilters.campaignSearch || '');
                      setModalCountry(selectedCard.defaultFilters.country || '');
                      setModalBuyerType(selectedCard.defaultFilters.buyerType || '');
                      setModalEmailStatus(selectedCard.defaultFilters.emailStatus || '');
                      setModalLeadStatus(selectedCard.defaultFilters.leadStatus || '');
                      setModalPriority(selectedCard.defaultFilters.priority || '');
                      setModalProvider(selectedCard.defaultFilters.provider || '');
                      setModalApiStatus('');
                      setModalStartDate(selectedCard.defaultFilters.startDate || '');
                      setModalEndDate(selectedCard.defaultFilters.endDate || '');
                    }}
                    className="text-xs text-indigo-600 hover:underline"
                  >
                    Reset to Default
                  </button>
                  <Link
                    href={selectedCard.fullPageHref}
                    className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    Open Full Page
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
                {selectedCard.kind !== 'api_usage' && (
                  <div className="relative lg:col-span-2">
                    <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                    <input
                      aria-label="Search inside card details"
                      value={modalSearch}
                      onChange={(e) => setModalSearch(e.target.value)}
                      placeholder="Search company, email, contact, subject..."
                      className="w-full rounded border bg-background pl-8 pr-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}

                {selectedCard.kind === 'api_usage' && (
                  <>
                    <select
                      aria-label="Filter by API provider"
                      value={modalProvider}
                      onChange={(e) => setModalProvider(e.target.value)}
                      className="rounded border bg-background px-2 py-1.5 text-xs lg:col-span-3"
                    >
                      <option value="">All Providers</option>
                      <option value="gemini">Google Gemini AI</option>
                      <option value="gemini_search">Gemini Search Grounding</option>
                      <option value="google_places">Google Places</option>
                      <option value="google_cse">Google Search API</option>
                      <option value="apollo">Apollo</option>
                      <option value="hunter">Hunter</option>
                    </select>
                    <select
                      aria-label="Filter by API call status"
                      value={modalApiStatus}
                      onChange={(e) => setModalApiStatus(e.target.value)}
                      className="rounded border bg-background px-2 py-1.5 text-xs lg:col-span-3"
                    >
                      <option value="">All Statuses</option>
                      <option value="success">Success</option>
                      <option value="cached">Cached</option>
                      <option value="rate_limited">Rate Limited</option>
                      <option value="error">Error</option>
                    </select>
                  </>
                )}

                {selectedCard.kind === 'buyers' && (
                  <>
                    <select
                      aria-label="Filter detail by country"
                      value={modalCountry}
                      onChange={(e) => setModalCountry(e.target.value)}
                      className="rounded border bg-background px-2 py-1.5 text-xs"
                    >
                      <option value="">All Countries</option>
                      {Object.keys(COUNTRY_LOCATIONS).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter detail by buyer category"
                      value={modalBuyerType}
                      onChange={(e) => setModalBuyerType(e.target.value)}
                      className="rounded border bg-background px-2 py-1.5 text-xs"
                    >
                      <option value="">All Categories</option>
                      {BUYER_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter detail by email status"
                      value={modalEmailStatus}
                      onChange={(e) => setModalEmailStatus(e.target.value)}
                      className="rounded border bg-background px-2 py-1.5 text-xs"
                    >
                      <option value="">All Email Statuses</option>
                      <option value="Not verified,Unknown">Unverified (Not verified + Unknown)</option>
                      {EMAIL_VALIDATION_STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter detail by priority"
                      value={modalPriority}
                      onChange={(e) => setModalPriority(e.target.value)}
                      className="rounded border bg-background px-2 py-1.5 text-xs"
                    >
                      <option value="">All Priorities</option>
                      {LEAD_PRIORITIES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter detail by CRM status"
                      value={modalLeadStatus}
                      onChange={(e) => setModalLeadStatus(e.target.value)}
                      className="sm:col-span-2 lg:col-span-4 rounded border bg-background px-2 py-1.5 text-xs"
                    >
                      <option value="">All CRM Statuses</option>
                      <option value="Qualified,Contacted,Replied,Interested,Meeting Scheduled,Negotiation,Converted">
                        All Qualified Stages
                      </option>
                      <option value="Interested,Meeting Scheduled,Negotiation">
                        All Interested Stages
                      </option>
                      {LEAD_STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <input
                      aria-label="Filter detail from date"
                      type="date"
                      value={modalStartDate}
                      onChange={(e) => setModalStartDate(e.target.value)}
                      className="rounded border bg-background px-2 py-1 text-xs"
                    />
                    <input
                      aria-label="Filter detail to date"
                      type="date"
                      value={modalEndDate}
                      onChange={(e) => setModalEndDate(e.target.value)}
                      className="rounded border bg-background px-2 py-1 text-xs"
                    />
                  </>
                )}
              </div>
            </div>

            {/* Detail Results */}
            <div className="max-h-[55vh] overflow-y-auto rounded-lg border">
              {modalLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground">Loading details...</div>
              ) : selectedCard.kind === 'buyers' ? (
                modalBuyers.length === 0 ? (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    No buyer records match the selected filters.
                  </div>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="border-b bg-muted/40 text-left text-muted-foreground sticky top-0">
                      <tr>
                        <th scope="col" className="p-2.5">Company</th>
                        <th scope="col" className="p-2.5">Contact &amp; Email</th>
                        <th scope="col" className="p-2.5">Location</th>
                        <th scope="col" className="p-2.5">Email Status</th>
                        <th scope="col" className="p-2.5">Score</th>
                        <th scope="col" className="p-2.5">CRM Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {modalBuyers.map((b) => (
                        <tr key={b._id} className="hover:bg-muted/30">
                          <td className="p-2.5 font-medium">
                            <Link href={`/buyers/${b._id}`} className="text-indigo-600 hover:underline">
                              {b.companyName}
                            </Link>
                            {b.isDemo && (
                              <Badge variant="warning" className="ml-1.5 text-[10px]">
                                Demo
                              </Badge>
                            )}
                          </td>
                          <td className="p-2.5">
                            <div>{b.contactName || '—'}</div>
                            <div className="text-muted-foreground">{b.email || 'Not available'}</div>
                          </td>
                          <td className="p-2.5">{[b.city, b.country].filter(Boolean).join(', ') || '—'}</td>
                          <td className="p-2.5">
                            <Badge
                              variant={
                                b.emailStatus === 'Validated'
                                  ? 'success'
                                  : b.emailStatus === 'Invalid'
                                    ? 'danger'
                                    : 'warning'
                              }
                            >
                              {b.emailStatus}
                            </Badge>
                          </td>
                          <td className="p-2.5 font-semibold">{b.leadScore}/100</td>
                          <td className="p-2.5">
                            <Badge variant="info">{b.leadStatus}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : selectedCard.kind === 'duplicates' ? (
                <div className="p-4 space-y-4 text-xs">
                  <div>
                    <h2 className="font-semibold mb-2">
                      Merged Duplicate Buyers ({modalDuplicates?.mergedBuyers.length || 0})
                    </h2>
                    {!modalDuplicates?.mergedBuyers.length ? (
                      <p className="text-muted-foreground">No merged duplicate buyer records yet.</p>
                    ) : (
                      <ul className="divide-y border rounded">
                        {modalDuplicates.mergedBuyers.map((m) => (
                          <li key={m._id} className="p-2.5 flex justify-between">
                            <span>
                              <strong>{m.companyName}</strong> ({m.email || m.buyerCode}) → merged into{' '}
                              {m.mergedIntoId?.companyName || 'Primary record'}
                            </span>
                            <span className="text-muted-foreground">{formatDate(m.updatedAt)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <h2 className="font-semibold mb-2">
                      Duplicates Blocked During Search ({modalDuplicates?.searchDuplicates.length || 0})
                    </h2>
                    {!modalDuplicates?.searchDuplicates.length ? (
                      <p className="text-muted-foreground">No duplicates flagged by search jobs yet.</p>
                    ) : (
                      <ul className="divide-y border rounded">
                        {modalDuplicates.searchDuplicates.map((s) => (
                          <li key={s._id} className="p-2.5 flex justify-between">
                            <span>
                              Search: {s.filters.productName || 'Discovery'} ({s.filters.country || 'Global'}) —{' '}
                              <strong>{s.duplicateCount} duplicate(s) prevented</strong>
                            </span>
                            <span className="text-muted-foreground">{formatDate(s.createdAt)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ) : selectedCard.kind === 'emails' ? (
                modalEmails.length === 0 ? (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    No matching email history records yet.
                  </div>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="border-b bg-muted/40 text-left text-muted-foreground sticky top-0">
                      <tr>
                        <th scope="col" className="p-2.5">Buyer / Recipient</th>
                        <th scope="col" className="p-2.5">Subject</th>
                        <th scope="col" className="p-2.5">Status</th>
                        <th scope="col" className="p-2.5">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {modalEmails.map((em) => (
                        <tr key={em._id}>
                          <td className="p-2.5">
                            {em.buyerId?._id ? (
                              <Link href={`/buyers/${em.buyerId._id}`} className="font-medium text-indigo-600 hover:underline">
                                {em.buyerId.companyName}
                              </Link>
                            ) : (
                              <span className="font-medium">—</span>
                            )}
                            <div className="text-muted-foreground">{em.recipientEmail}</div>
                          </td>
                          <td className="p-2.5">{em.subject}</td>
                          <td className="p-2.5">
                            <Badge variant={em.status === 'replied' ? 'success' : em.status === 'bounced' ? 'danger' : 'info'}>
                              {em.status}
                            </Badge>
                          </td>
                          <td className="p-2.5">{formatDate(em.sentAt || em.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : selectedCard.kind === 'api_usage' ? (
                modalApiLogs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    No API usage logs match your filter.
                  </div>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="border-b bg-muted/40 text-left text-muted-foreground sticky top-0">
                      <tr>
                        <th scope="col" className="p-2.5">Provider</th>
                        <th scope="col" className="p-2.5">Operation</th>
                        <th scope="col" className="p-2.5">Status</th>
                        <th scope="col" className="p-2.5">Credits / Cost</th>
                        <th scope="col" className="p-2.5">Latency</th>
                        <th scope="col" className="p-2.5">Details / Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {modalApiLogs.map((log) => (
                        <tr key={log._id}>
                          <td className="p-2.5 font-medium">{log.providerKey}</td>
                          <td className="p-2.5">{log.operation}</td>
                          <td className="p-2.5">
                            <Badge
                              variant={
                                log.status === 'success' || log.status === 'cached'
                                  ? 'success'
                                  : log.status === 'rate_limited'
                                    ? 'warning'
                                    : 'danger'
                              }
                            >
                              {log.status}
                            </Badge>
                          </td>
                          <td className="p-2.5">
                            {log.creditsUsed} (${log.estimatedCostUsd})
                          </td>
                          <td className="p-2.5">{log.latencyMs} ms</td>
                          <td className="p-2.5 text-muted-foreground">
                            {log.errorMessage ? log.errorMessage.slice(0, 80) : formatDate(log.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : modalCampaigns.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  No active or scheduled campaigns right now.
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead className="border-b bg-muted/40 text-left text-muted-foreground sticky top-0">
                    <tr>
                      <th scope="col" className="p-2.5">Campaign</th>
                      <th scope="col" className="p-2.5">Status</th>
                      <th scope="col" className="p-2.5">Recipients</th>
                      <th scope="col" className="p-2.5">Sent / Replied / Bounced</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {modalCampaigns.map((c) => (
                      <tr key={c._id}>
                        <td className="p-2.5 font-medium">{c.name}</td>
                        <td className="p-2.5"><Badge variant="info">{c.status}</Badge></td>
                        <td className="p-2.5">{c.metrics.totalRecipients}</td>
                        <td className="p-2.5">
                          {c.metrics.sent} / {c.metrics.replied} / {c.metrics.bounced}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </ModalDialog>
    </AppShell>
  );
}
