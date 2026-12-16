'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BUYER_CATEGORIES,
  BUYER_EXPORT_COLUMNS,
  COUNTRY_LOCATIONS,
  EMAIL_VALIDATION_STATUSES,
  LEAD_PRIORITIES,
  LEAD_STATUSES,
} from '@gbf/shared';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ModalDialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/ToastProvider';
import { apiDownload, apiRequest } from '@/lib/api';
import { Download, GitMerge, Search, ShieldCheck, Sparkles } from 'lucide-react';

interface BuyerRow {
  _id: string;
  buyerCode: string;
  companyName: string;
  contactName?: string;
  designation?: string;
  email?: string;
  emailStatus: string;
  phone?: string;
  normalizedPhone?: string;
  country?: string;
  city?: string;
  buyerType: string;
  leadScore: number;
  priority: string;
  leadStatus: string;
  isDemo?: boolean;
}

export default function BuyersDatabasePage() {
  const { toast } = useToast();
  const [buyers, setBuyers] = useState<BuyerRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [emailStatus, setEmailStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [leadStatus, setLeadStatus] = useState('');
  const [buyerType, setBuyerType] = useState('');
  const [productId, setProductId] = useState('');
  const [isDemo, setIsDemo] = useState('');
  const [initializedFromUrl, setInitializedFromUrl] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<string>('Qualified');

  const [exportOpen, setExportOpen] = useState(false);
  const [exportCols, setExportCols] = useState<string[]>(
    BUYER_EXPORT_COLUMNS.map((c) => c.key)
  );
  const [exportFormat, setExportFormat] = useState<'xlsx' | 'csv'>('xlsx');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('search')) setSearch(sp.get('search') || '');
    if (sp.get('country')) setCountry(sp.get('country') || '');
    if (sp.get('emailStatus')) setEmailStatus(sp.get('emailStatus') || '');
    if (sp.get('priority')) setPriority(sp.get('priority') || '');
    if (sp.get('leadStatus')) setLeadStatus(sp.get('leadStatus') || '');
    if (sp.get('buyerType')) setBuyerType(sp.get('buyerType') || '');
    if (sp.get('productId')) setProductId(sp.get('productId') || '');
    if (sp.get('isDemo')) setIsDemo(sp.get('isDemo') || '');
    setInitializedFromUrl(true);
  }, []);

  const load = useCallback(async () => {
    if (!initializedFromUrl) return;
    const qs = new URLSearchParams({ page: String(page), limit: '20' });
    if (search) qs.set('search', search);
    if (country) qs.set('country', country);
    if (emailStatus) qs.set('emailStatus', emailStatus);
    if (priority) qs.set('priority', priority);
    if (leadStatus) qs.set('leadStatus', leadStatus);
    if (buyerType) qs.set('buyerType', buyerType);
    if (productId) qs.set('productId', productId);
    if (isDemo) qs.set('isDemo', isDemo);

    const { data, meta } = await apiRequest<BuyerRow[]>(`/buyers?${qs.toString()}`);
    setBuyers(data);
    setTotal(Number(meta?.total || 0));
    setTotalPages(Number(meta?.totalPages || 1));
  }, [initializedFromUrl, page, search, country, emailStatus, priority, leadStatus, buyerType, productId, isDemo]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleBulkStatus = async () => {
    if (!selectedIds.length) return;
    await apiRequest('/buyers/bulk', {
      method: 'POST',
      body: JSON.stringify({
        buyerIds: selectedIds,
        action: 'update_status',
        leadStatus: bulkStatus,
      }),
    });
    toast({ type: 'success', title: `Updated ${selectedIds.length} buyer(s)` });
    setSelectedIds([]);
    await load();
  };

  const handleMergeSelected = async () => {
    if (selectedIds.length < 2) {
      toast({ type: 'warning', title: 'Select at least 2 buyers to merge' });
      return;
    }
    await apiRequest('/buyers/merge', {
      method: 'POST',
      body: JSON.stringify({
        primaryBuyerId: selectedIds[0],
        duplicateBuyerIds: selectedIds.slice(1),
      }),
    });
    toast({ type: 'success', title: 'Duplicate records merged into primary buyer' });
    setSelectedIds([]);
    await load();
  };

  const handleBulkVerify = async () => {
    if (!selectedIds.length) return;
    const { data } = await apiRequest<{ processed: number }>('/verification/bulk', {
      method: 'POST',
      body: JSON.stringify({ buyerIds: selectedIds }),
    });
    toast({ type: 'success', title: `Verified ${data.processed} email(s)` });
    await load();
  };

  const handleExport = async () => {
    const blob = await apiDownload('/buyers/export', {
      method: 'POST',
      body: JSON.stringify({
        format: exportFormat,
        columns: exportCols,
        buyerIds: selectedIds.length ? selectedIds : undefined,
        filters: {
          country: country || undefined,
          emailStatus: emailStatus || undefined,
          priority: priority || undefined,
          leadStatus: leadStatus || undefined,
        },
      }),
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `buyers-export.${exportFormat}`;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
  };

  return (
    <AppShell
      title="Buyer Database & CRM"
      subtitle={`${total} total buyer record(s)`}
      actions={
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setExportOpen(true)}>
            <Download className="h-4 w-4" /> Export
          </Button>
          <Link
            href="/manual-export"
            className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            + Add Buyer
          </Link>
        </div>
      }
    >
      {/* Filters */}
      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-2.5" />
              <input
                aria-label="Search buyers"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search company, contact, email, city..."
                className="w-full rounded-md border bg-background pl-8 pr-3 py-1.5 text-xs min-h-[36px]"
              />
            </div>
            <select
              aria-label="Filter by country"
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setPage(1);
              }}
              className="rounded-md border bg-background px-2.5 py-1.5 text-xs"
            >
              <option value="">All Countries</option>
              {Object.keys(COUNTRY_LOCATIONS).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Filter by email status"
              value={emailStatus}
              onChange={(e) => {
                setEmailStatus(e.target.value);
                setPage(1);
              }}
              className="rounded-md border bg-background px-2.5 py-1.5 text-xs"
            >
              <option value="">All Email Statuses</option>
              <option value="Not verified,Unknown">Unverified (Not verified + Unknown)</option>
              {EMAIL_VALIDATION_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Filter by priority"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                setPage(1);
              }}
              className="rounded-md border bg-background px-2.5 py-1.5 text-xs"
            >
              <option value="">All Priorities</option>
              {LEAD_PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <select
              aria-label="Filter by lead status"
              value={leadStatus}
              onChange={(e) => {
                setLeadStatus(e.target.value);
                setPage(1);
              }}
              className="rounded-md border bg-background px-2.5 py-1.5 text-xs"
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
            <select
              aria-label="Filter by buyer type"
              value={buyerType}
              onChange={(e) => {
                setBuyerType(e.target.value);
                setPage(1);
              }}
              className="rounded-md border bg-background px-2.5 py-1.5 text-xs"
            >
              <option value="">All Buyer Types</option>
              {BUYER_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          {(search || country || emailStatus || priority || leadStatus || buyerType || productId || isDemo) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">Active filters applied</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setCountry('');
                  setEmailStatus('');
                  setPriority('');
                  setLeadStatus('');
                  setBuyerType('');
                  setProductId('');
                  setIsDemo('');
                  setPage(1);
                }}
              >
                Reset All Filters
              </Button>
            </div>
          )}

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 p-2.5 text-xs">
              <span className="font-semibold">{selectedIds.length} selected</span>
              <select
                aria-label="Bulk status target"
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value)}
                className="rounded border bg-background px-2 py-1"
              >
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <Button size="sm" variant="outline" onClick={() => void handleBulkStatus()}>
                Apply Status
              </Button>
              <Button size="sm" variant="outline" onClick={() => void handleBulkVerify()}>
                <ShieldCheck className="h-3.5 w-3.5" /> Verify Emails
              </Button>
              {selectedIds.length >= 2 && (
                <Button size="sm" variant="outline" onClick={() => void handleMergeSelected()}>
                  <GitMerge className="h-3.5 w-3.5" /> Merge Duplicates
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Buyers Table */}
      <Card>
        <CardContent className="p-0">
          <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="buyers-table-cap">
            <table className="w-full text-sm">
              <caption id="buyers-table-cap" className="visually-hidden">
                International buyers CRM directory
              </caption>
              <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="p-3">
                    <input
                      type="checkbox"
                      aria-label="Select all visible buyers"
                      checked={buyers.length > 0 && selectedIds.length === buyers.length}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? buyers.map((b) => b._id) : [])
                      }
                    />
                  </th>
                  <th scope="col" className="p-3">Company</th>
                  <th scope="col" className="p-3">Contact &amp; Email</th>
                  <th scope="col" className="p-3">Location</th>
                  <th scope="col" className="p-3">Category</th>
                  <th scope="col" className="p-3">Score</th>
                  <th scope="col" className="p-3">CRM Status</th>
                  <th scope="col" className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {buyers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-muted-foreground">
                      No buyer records match your filters.
                    </td>
                  </tr>
                ) : (
                  buyers.map((b) => (
                    <tr key={b._id} className="hover:bg-muted/30">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${b.companyName}`}
                          checked={selectedIds.includes(b._id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, b._id]
                                : prev.filter((id) => id !== b._id)
                            )
                          }
                        />
                      </td>
                      <th scope="row" className="p-3 text-left font-medium">
                        <Link href={`/buyers/${b._id}`} className="text-indigo-600 hover:underline">
                          {b.companyName}
                        </Link>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-muted-foreground">
                          <span>{b.buyerCode}</span>
                          {b.isDemo && <Badge variant="warning">Demo</Badge>}
                        </div>
                      </th>
                      <td className="p-3 text-xs">
                        <div>{b.contactName || '—'}</div>
                        <div className="text-muted-foreground">{b.email || 'Not available'}</div>
                        <Badge
                          variant={
                            b.emailStatus === 'Validated'
                              ? 'success'
                              : b.emailStatus === 'Invalid'
                                ? 'danger'
                                : b.emailStatus === 'Risky'
                                  ? 'warning'
                                  : 'outline'
                          }
                          className="mt-1"
                        >
                          {b.emailStatus}
                        </Badge>
                      </td>
                      <td className="p-3 text-xs">
                        {[b.city, b.country].filter(Boolean).join(', ') || '—'}
                      </td>
                      <td className="p-3 text-xs">{b.buyerType}</td>
                      <td className="p-3 text-xs">
                        <div className="font-semibold">{b.leadScore}/100</div>
                        <div className="text-[11px] text-muted-foreground">{b.priority}</div>
                      </td>
                      <td className="p-3">
                        <Badge variant="info">{b.leadStatus}</Badge>
                      </td>
                      <td className="p-3">
                        <Link
                          href={`/buyers/${b._id}`}
                          className="inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs hover:bg-accent"
                        >
                          <Sparkles className="h-3 w-3" /> Details
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t p-3 text-xs">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <ModalDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export Buyers Dataset"
        description="Formula-injection protected Excel (.xlsx) with multiple summary sheets or CSV."
      >
        <div className="space-y-4">
          <div className="flex gap-4 text-sm">
            <label className="inline-flex items-center gap-2">
              <input
                type="radio"
                name="fmt"
                checked={exportFormat === 'xlsx'}
                onChange={() => setExportFormat('xlsx')}
              />
              Excel (.xlsx multi-sheet)
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="radio"
                name="fmt"
                checked={exportFormat === 'csv'}
                onChange={() => setExportFormat('csv')}
              />
              CSV (.csv)
            </label>
          </div>
          <div>
            <p className="text-xs font-semibold mb-2">Select Export Columns</p>
            <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto text-xs">
              {BUYER_EXPORT_COLUMNS.map((c) => (
                <label key={c.key} className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={exportCols.includes(c.key)}
                    onChange={(e) =>
                      setExportCols((prev) =>
                        e.target.checked
                          ? [...prev, c.key]
                          : prev.filter((k) => k !== c.key)
                      )
                    }
                  />
                  {c.label}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setExportOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleExport()}>Download Export</Button>
          </div>
        </div>
      </ModalDialog>
    </AppShell>
  );
}
