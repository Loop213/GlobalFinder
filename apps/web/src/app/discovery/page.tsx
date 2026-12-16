'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BUYER_CATEGORIES, COUNTRY_LOCATIONS } from '@gbf/shared';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';
import { Sparkles, Search, StopCircle, CheckSquare, Plus } from 'lucide-react';

interface SearchJobItem {
  _id: string;
  status: string;
  progress: number;
  totalFound: number;
  importedCount: number;
  duplicateCount: number;
  apiCreditsUsed: number;
  estimatedCostUsd: number;
  errorMessage?: string;
  filters: { productName?: string; country?: string; state?: string; city?: string; dataSources: string[] };
  createdAt: string;
}

interface SearchResultItem {
  _id: string;
  companyName: string;
  contactName?: string;
  designation?: string;
  email?: string;
  phone?: string;
  website?: string;
  country?: string;
  city?: string;
  provider: string;
  isDuplicate: boolean;
  importedBuyerId?: string;
  relevanceEvidence: string[];
}

export default function DiscoveryPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState<{ _id: string; name: string; offeringType: string; category: string }[]>([]);
  const [history, setHistory] = useState<SearchJobItem[]>([]);
  const [activeJob, setActiveJob] = useState<SearchJobItem | null>(null);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [productId, setProductId] = useState('');
  const [country, setCountry] = useState('United States');
  const [stateName, setStateName] = useState('Texas');
  const [city, setCity] = useState('Houston');
  const [postalCode, setPostalCode] = useState('');
  const [industry, setIndustry] = useState('');
  const [companySize, setCompanySize] = useState('');
  const [buyerCategory, setBuyerCategory] = useState('Wellness store');
  const [contactDesignation, setContactDesignation] = useState('');
  const [keywords, setKeywords] = useState<string[]>(['singing bowls wellness wholesale']);
  const [newKw, setNewKw] = useState('');
  const [dataSources, setDataSources] = useState<string[]>(['google_places']);
  const [requireWebsite, setRequireWebsite] = useState(false);
  const [requireEmail, setRequireEmail] = useState(false);
  const [requirePhone, setRequirePhone] = useState(false);
  const [maxResults, setMaxResults] = useState(25);
  const [generatingKw, setGeneratingKw] = useState(false);

  const statesForCountry = Object.keys(COUNTRY_LOCATIONS[country] || {});
  const citiesForState = (COUNTRY_LOCATIONS[country] || {})[stateName] || [];

  const loadHistory = async () => {
    const [pRes, hRes] = await Promise.all([
      apiRequest<{ _id: string; name: string; offeringType: string; category: string }[]>('/products'),
      apiRequest<SearchJobItem[]>('/search/history'),
    ]);
    setProducts(pRes.data);
    setHistory(hRes.data);
    if (!productId && pRes.data.length > 0) setProductId(pRes.data[0]._id);
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const loadJobDetail = async (id: string) => {
    const { data } = await apiRequest<{ job: SearchJobItem; results: SearchResultItem[] }>(
      `/search/${id}`
    );
    setActiveJob(data.job);
    setResults(data.results);
  };

  useEffect(() => {
    if (!activeJob || !['queued', 'running'].includes(activeJob.status)) return;
    const timer = setInterval(() => {
      void loadJobDetail(activeJob._id);
    }, 1500);
    return () => clearInterval(timer);
  }, [activeJob]);

  const handleGenerateKeywords = async () => {
    setGeneratingKw(true);
    try {
      const selectedProd = products.find((p) => p._id === productId);
      const { data } = await apiRequest<{ keywords: string[]; source: string }>(
        '/ai/generate-keywords',
        {
          method: 'POST',
          body: JSON.stringify({
            productId: productId || undefined,
            productName: selectedProd?.name || 'B2B Wholesale Products',
            offeringType: selectedProd?.offeringType || 'product',
            category: selectedProd?.category || 'General',
            country,
            state: stateName,
            city,
            buyerCategory,
            contactDesignation,
          }),
        }
      );
      setKeywords(data.keywords);
      toast({
        type: 'success',
        title: `Generated ${data.keywords.length} keywords`,
        description: `Source: ${data.source}. Review and edit before running discovery.`,
      });
    } finally {
      setGeneratingKw(false);
    }
  };

  const handleStartSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data } = await apiRequest<SearchJobItem>('/search', {
        method: 'POST',
        body: JSON.stringify({
          productId: productId || undefined,
          country,
          state: stateName,
          city,
          postalCode: postalCode || undefined,
          industry: industry || undefined,
          companySize: companySize || undefined,
          buyerCategory,
          contactDesignation: contactDesignation || undefined,
          keywords,
          generatedKeywords: keywords,
          dataSources,
          requireWebsite,
          requireEmail,
          requirePhone,
          maxResults,
        }),
      });
      setActiveJob(data);
      setResults([]);
      toast({ type: 'info', title: 'Buyer search queued' });
      await loadJobDetail(data._id);
      await loadHistory();
    } catch (err) {
      toast({
        type: 'error',
        title: 'Search failed',
        description: err instanceof Error ? err.message : 'Error',
      });
    }
  };

  const handleCancel = async () => {
    if (!activeJob) return;
    await apiRequest(`/search/${activeJob._id}/cancel`, { method: 'POST' });
    await loadJobDetail(activeJob._id);
    toast({ type: 'warning', title: 'Search cancelled' });
  };

  const handleImportSelected = async () => {
    if (!activeJob || selectedIds.length === 0) return;
    const { data } = await apiRequest<{ importedCount: number }>(
      `/search/${activeJob._id}/import-results`,
      {
        method: 'POST',
        body: JSON.stringify({ resultIds: selectedIds, productId: productId || undefined }),
      }
    );
    toast({
      type: 'success',
      title: `Imported ${data.importedCount} buyer(s) to CRM`,
    });
    setSelectedIds([]);
    await loadJobDetail(activeJob._id);
  };

  return (
    <AppShell
      title="International Buyer Discovery"
      subtitle="Country → State → City search with Gemini AI keywords & authorized API adapters"
      actions={
        <Link
          href="/manual-export"
          className="rounded-lg border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
        >
          Switch to Manual Research
        </Link>
      }
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Search Filters &amp; AI Keywords</CardTitle>
            <CardDescription>
              Authorized APIs only. If API keys are unconfigured, no synthetic buyers are fabricated.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <search>
              <form onSubmit={handleStartSearch} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="disc-prod" className="block text-xs font-medium mb-1">
                      Product or Service
                    </label>
                    <select
                      id="disc-prod"
                      value={productId}
                      onChange={(e) => setProductId(e.target.value)}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    >
                      <option value="">Any / Custom</option>
                      {products.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name} ({p.offeringType})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="disc-cat" className="block text-xs font-medium mb-1">
                      Buyer Category
                    </label>
                    <select
                      id="disc-cat"
                      value={buyerCategory}
                      onChange={(e) => setBuyerCategory(e.target.value)}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    >
                      {BUYER_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Cascading Country -> State -> City */}
                <div className="grid sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="disc-country" className="block text-xs font-medium mb-1">
                      Country
                    </label>
                    <select
                      id="disc-country"
                      value={country}
                      onChange={(e) => {
                        const c = e.target.value;
                        setCountry(c);
                        const firstState = Object.keys(COUNTRY_LOCATIONS[c] || {})[0] || '';
                        setStateName(firstState);
                        setCity(((COUNTRY_LOCATIONS[c] || {})[firstState] || [])[0] || '');
                      }}
                      className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                    >
                      {Object.keys(COUNTRY_LOCATIONS).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="disc-state" className="block text-xs font-medium mb-1">
                      State / Region
                    </label>
                    <select
                      id="disc-state"
                      value={stateName}
                      onChange={(e) => {
                        const s = e.target.value;
                        setStateName(s);
                        setCity(((COUNTRY_LOCATIONS[country] || {})[s] || [])[0] || '');
                      }}
                      className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                    >
                      <option value="">Any State</option>
                      {statesForCountry.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="disc-city" className="block text-xs font-medium mb-1">
                      City
                    </label>
                    <select
                      id="disc-city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                    >
                      <option value="">Any City</option>
                      {citiesForState.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="disc-zip" className="block text-xs font-medium mb-1">
                      Postal Code
                    </label>
                    <input
                      id="disc-zip"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="disc-ind" className="block text-xs font-medium mb-1">
                      Industry
                    </label>
                    <input
                      id="disc-ind"
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      placeholder="Wellness / SaaS"
                      className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="disc-size" className="block text-xs font-medium mb-1">
                      Company Size
                    </label>
                    <select
                      id="disc-size"
                      value={companySize}
                      onChange={(e) => setCompanySize(e.target.value)}
                      className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                    >
                      <option value="">Any</option>
                      <option value="1-10">1-10</option>
                      <option value="11-50">11-50</option>
                      <option value="51-200">51-200</option>
                      <option value="201+">201+</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="disc-desig" className="block text-xs font-medium mb-1">
                      Contact Designation
                    </label>
                    <input
                      id="disc-desig"
                      value={contactDesignation}
                      onChange={(e) => setContactDesignation(e.target.value)}
                      placeholder="Talent Acquisition / Buyer"
                      className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="disc-max" className="block text-xs font-medium mb-1">
                      Max Results
                    </label>
                    <input
                      id="disc-max"
                      type="number"
                      min={1}
                      max={200}
                      value={maxResults}
                      onChange={(e) => setMaxResults(Number(e.target.value))}
                      className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* Keyword Generator */}
                <div className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">Search Keywords (Editable)</span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={generatingKw}
                      onClick={() => void handleGenerateKeywords()}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                      {generatingKw ? 'Generating...' : 'Generate Keywords with Gemini AI'}
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {keywords.map((kw) => (
                      <span
                        key={kw}
                        className="inline-flex items-center gap-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1 text-xs text-indigo-700 dark:text-indigo-300"
                      >
                        {kw}
                        <button
                          type="button"
                          aria-label={`Remove keyword ${kw}`}
                          onClick={() => setKeywords((k) => k.filter((x) => x !== kw))}
                          className="ml-1 font-bold hover:text-destructive"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      aria-label="Add custom search keyword"
                      value={newKw}
                      onChange={(e) => setNewKw(e.target.value)}
                      placeholder="Add custom keyword..."
                      className="flex-1 rounded-md border bg-background px-2.5 py-1.5 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        if (newKw.trim()) {
                          setKeywords((k) => Array.from(new Set([...k, newKw.trim()])));
                          setNewKw('');
                        }
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </Button>
                  </div>
                </div>

                {/* Authorized Data Sources & Availability */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap gap-3 text-xs">
                    {[
                      { id: 'google_places', label: 'Google Places API' },
                      { id: 'google_cse', label: 'Google Search API' },
                      { id: 'apollo', label: 'Apollo API' },
                      { id: 'hunter', label: 'Hunter API' },
                      { id: 'gemini_search', label: 'Gemini Search Grounding' },
                    ].map((src) => (
                      <label key={src.id} className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={dataSources.includes(src.id)}
                          onChange={(e) =>
                            setDataSources((prev) =>
                              e.target.checked
                                ? [...prev, src.id]
                                : prev.filter((x) => x !== src.id)
                            )
                          }
                        />
                        {src.label}
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs">
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={requireWebsite}
                        onChange={(e) => setRequireWebsite(e.target.checked)}
                      />
                      Has Website
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={requireEmail}
                        onChange={(e) => setRequireEmail(e.target.checked)}
                      />
                      Has Email
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={requirePhone}
                        onChange={(e) => setRequirePhone(e.target.checked)}
                      />
                      Has Phone
                    </label>
                  </div>
                </div>

                <Button type="submit" disabled={dataSources.length === 0}>
                  <Search className="h-4 w-4" aria-hidden="true" />
                  Start Authorized Discovery
                </Button>
              </form>
            </search>
          </CardContent>
        </Card>

        {/* Search History */}
        <Card>
          <CardHeader>
            <CardTitle>Search History</CardTitle>
            <CardDescription>Click a previous run to inspect results</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[460px] overflow-y-auto">
            {history.length === 0 ? (
              <p className="text-xs text-muted-foreground">No searches run yet.</p>
            ) : (
              history.map((h) => (
                <button
                  key={h._id}
                  type="button"
                  onClick={() => void loadJobDetail(h._id)}
                  className="w-full text-left rounded-lg border p-3 hover:bg-accent transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">
                      {h.filters.productName || h.filters.city || h.filters.country || 'Discovery Run'}
                    </span>
                    <Badge
                      variant={
                        h.status === 'completed'
                          ? 'success'
                          : h.status === 'cancelled'
                            ? 'warning'
                            : 'info'
                      }
                    >
                      {h.status}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Found: {h.totalFound} • Duplicates: {h.duplicateCount} • Credits: {h.apiCreditsUsed}
                  </p>
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Active Search Progress & Results */}
      {activeJob && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>
                Search Job Status: {activeJob.status.toUpperCase()} ({activeJob.progress}%)
              </CardTitle>
              <CardDescription>
                Found {activeJob.totalFound} results • Credits: {activeJob.apiCreditsUsed} ($
                {activeJob.estimatedCostUsd})
              </CardDescription>
            </div>
            <div className="flex gap-2">
              {['queued', 'running'].includes(activeJob.status) && (
                <Button variant="destructive" size="sm" onClick={() => void handleCancel()}>
                  <StopCircle className="h-4 w-4" /> Cancel
                </Button>
              )}
              {selectedIds.length > 0 && (
                <Button size="sm" onClick={() => void handleImportSelected()}>
                  <CheckSquare className="h-4 w-4" /> Import Selected ({selectedIds.length})
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {activeJob.errorMessage && (
              <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs">
                <p className="font-semibold">Provider Notice:</p>
                <p className="mt-1">{activeJob.errorMessage}</p>
                <div className="mt-2 flex gap-2">
                  <Link href="/integrations" className="text-indigo-600 underline">
                    Configure API Credentials
                  </Link>
                  <span>•</span>
                  <Link href="/manual-export" className="text-indigo-600 underline">
                    Use Manual Research Option
                  </Link>
                </div>
              </div>
            )}

            {results.length > 0 && (
              <div className="table-wrapper" tabIndex={0} role="region" aria-label="Discovery results">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th scope="col" className="p-2">Select</th>
                      <th scope="col" className="p-2">Company</th>
                      <th scope="col" className="p-2">Contact / Email</th>
                      <th scope="col" className="p-2">Location</th>
                      <th scope="col" className="p-2">Source</th>
                      <th scope="col" className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {results.map((r) => (
                      <tr key={r._id}>
                        <td className="p-2">
                          <input
                            type="checkbox"
                            disabled={r.isDuplicate || Boolean(r.importedBuyerId)}
                            checked={selectedIds.includes(r._id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, r._id]
                                  : prev.filter((id) => id !== r._id)
                              )
                            }
                            aria-label={`Select ${r.companyName}`}
                          />
                        </td>
                        <td className="p-2 font-medium">
                          {r.companyName}
                          {r.website && (
                            <div className="text-xs text-indigo-600 truncate max-w-[200px]">
                              {r.website}
                            </div>
                          )}
                        </td>
                        <td className="p-2 text-xs">
                          <div>{r.contactName || '—'}</div>
                          <div className="text-muted-foreground">{r.email || r.phone || '—'}</div>
                        </td>
                        <td className="p-2 text-xs">
                          {[r.city, r.country].filter(Boolean).join(', ')}
                        </td>
                        <td className="p-2 text-xs">{r.provider}</td>
                        <td className="p-2">
                          {r.importedBuyerId ? (
                            <Badge variant="success">Imported</Badge>
                          ) : r.isDuplicate ? (
                            <Badge variant="warning">Duplicate</Badge>
                          ) : (
                            <Badge variant="info">New</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </AppShell>
  );
}
