'use client';

import React, { useEffect, useState } from 'react';
import { BUYER_CATEGORIES, RESEARCH_SOURCES } from '@gbf/shared';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiDownload, apiRequest } from '@/lib/api';
import { Download, Globe, Upload, FileSpreadsheet } from 'lucide-react';

interface PreviewResponse {
  headers: string[];
  rows: Record<string, string>[];
  totalRows: number;
  suggestedMapping: Record<string, string>;
}

interface ImportReport {
  totalProcessed: number;
  successful: number;
  skipped: number;
  duplicate: number;
  failed: number;
  errors: { row: number; companyName?: string; reason: string }[];
}

const DB_TARGET_FIELDS = [
  { value: '', label: 'Skip Column' },
  { value: 'companyName', label: 'Company Name*' },
  { value: 'contactName', label: 'Contact Name' },
  { value: 'designation', label: 'Designation' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'website', label: 'Website' },
  { value: 'country', label: 'Country' },
  { value: 'state', label: 'State' },
  { value: 'city', label: 'City' },
  { value: 'postalCode', label: 'Postal Code' },
  { value: 'industry', label: 'Industry' },
  { value: 'buyerType', label: 'Buyer Type' },
  { value: 'relevantProducts', label: 'Relevant Products' },
  { value: 'linkedinUrl', label: 'LinkedIn URL' },
  { value: 'researchSource', label: 'Research Source' },
  { value: 'sourceUrl', label: 'Source URL' },
  { value: 'notes', label: 'Notes' },
];

export default function ManualExportPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState<{ _id: string; name: string }[]>([]);
  const [productId, setProductId] = useState('');

  // Manual entry & website extractor
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [designation, setDesignation] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [country, setCountry] = useState('');
  const [stateName, setStateName] = useState('');
  const [city, setCity] = useState('');
  const [buyerType, setBuyerType] = useState('Wholesaler');
  const [researchSource, setResearchSource] = useState('Google Search');
  const [sourceUrl, setSourceUrl] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [extracting, setExtracting] = useState(false);

  // Import state
  const [pastedText, setPastedText] = useState('');
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importReport, setImportReport] = useState<ImportReport | null>(null);

  useEffect(() => {
    apiRequest<{ _id: string; name: string }[]>('/products')
      .then((res) => setProducts(res.data))
      .catch(() => {});
  }, []);

  const handleExtractWebsite = async () => {
    if (!website.trim()) return;
    setExtracting(true);
    try {
      const { data } = await apiRequest<{
        companyTitle: string | null;
        description: string | null;
        publicEmails: string[];
        publicPhones: string[];
        linkedinUrl: string | null;
        warnings: string[];
      }>('/buyers/extract-website', {
        method: 'POST',
        body: JSON.stringify({ url: website }),
      });

      if (data.companyTitle && !companyName) setCompanyName(data.companyTitle);
      if (data.description && !description) setDescription(data.description);
      if (data.publicEmails[0] && !email) setEmail(data.publicEmails[0]);
      if (data.publicPhones[0] && !phone) setPhone(data.publicPhones[0]);
      if (!sourceUrl) setSourceUrl(website);

      toast({
        type: data.warnings.length ? 'warning' : 'success',
        title: 'Website extraction finished',
        description:
          data.warnings[0] ||
          `Found ${data.publicEmails.length} public email(s) and ${data.publicPhones.length} phone(s).`,
      });
    } catch (err) {
      toast({
        type: 'error',
        title: 'Extraction failed',
        description: err instanceof Error ? err.message : 'Unable to reach website',
      });
    } finally {
      setExtracting(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/buyers', {
        method: 'POST',
        body: JSON.stringify({
          companyName,
          contactName: contactName || undefined,
          designation: designation || undefined,
          email: email || undefined,
          phone: phone || undefined,
          website: website || undefined,
          country: country || undefined,
          state: stateName || undefined,
          city: city || undefined,
          buyerType,
          researchSource,
          sourceUrl: sourceUrl || undefined,
          description: description || undefined,
          notes: notes || undefined,
          productId: productId || undefined,
        }),
      });
      toast({ type: 'success', title: 'Buyer added', description: `${companyName} saved to CRM.` });
      setCompanyName('');
      setContactName('');
      setEmail('');
      setPhone('');
      setWebsite('');
      setNotes('');
    } catch (err) {
      toast({
        type: 'error',
        title: 'Could not add buyer',
        description: err instanceof Error ? err.message : 'Validation or duplicate error',
      });
    }
  };

  const handleDownloadTemplate = async () => {
    const blob = await apiDownload('/buyers/import/template');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'global-buyer-finder-template.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await apiRequest<PreviewResponse>('/buyers/import/preview', {
      method: 'POST',
      body: form,
    });
    setPreview(data);
    setMapping(data.suggestedMapping);
    setImportReport(null);
  };

  const handlePastePreview = async () => {
    if (!pastedText.trim()) return;
    const { data } = await apiRequest<PreviewResponse>('/buyers/import/preview', {
      method: 'POST',
      body: JSON.stringify({ pastedText }),
    });
    setPreview(data);
    setMapping(data.suggestedMapping);
    setImportReport(null);
  };

  const handleRunImport = async () => {
    if (!preview) return;
    const { data } = await apiRequest<ImportReport>('/buyers/import', {
      method: 'POST',
      body: JSON.stringify({
        rows: preview.rows,
        columnMapping: mapping,
        productId: productId || undefined,
        defaultResearchSource: researchSource,
      }),
    });
    setImportReport(data);
    toast({
      type: data.failed > 0 ? 'warning' : 'success',
      title: 'Import completed',
      description: `${data.successful} imported, ${data.duplicate} duplicates, ${data.failed} failed.`,
    });
  };

  return (
    <AppShell
      title="Manual Export & Research"
      subtitle="Manual B2B entry, public website extraction, Excel/CSV/TSV import with column mapping"
      actions={
        <Button variant="outline" size="sm" onClick={() => void handleDownloadTemplate()}>
          <Download className="h-4 w-4" aria-hidden="true" />
          Download Excel Template
        </Button>
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Manual Entry & Website Extractor */}
        <Card>
          <CardHeader>
            <CardTitle>Add Researched Buyer Manually</CardTitle>
            <CardDescription>
              Record buyers from Google Maps, LinkedIn, Trade Shows, or Company Websites.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <div className="flex gap-2 items-end">
                <div className="flex-1">
                  <label htmlFor="me-web" className="block text-xs font-medium mb-1">
                    Company Website (Optional Auto-Extract)
                  </label>
                  <input
                    id="me-web"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://company-website.com"
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <Button
                  variant="outline"
                  disabled={extracting || !website.trim()}
                  onClick={() => void handleExtractWebsite()}
                >
                  <Globe className="h-4 w-4" />
                  {extracting ? 'Scanning...' : 'Extract Public Info'}
                </Button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="me-company" className="block text-xs font-medium mb-1">
                    Company Name *
                  </label>
                  <input
                    id="me-company"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="me-type" className="block text-xs font-medium mb-1">
                    Buyer Category
                  </label>
                  <select
                    id="me-type"
                    value={buyerType}
                    onChange={(e) => setBuyerType(e.target.value)}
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

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="me-contact" className="block text-xs font-medium mb-1">
                    Contact Name
                  </label>
                  <input
                    id="me-contact"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="me-desig" className="block text-xs font-medium mb-1">
                    Designation
                  </label>
                  <input
                    id="me-desig"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="me-email" className="block text-xs font-medium mb-1">
                    Public Business Email
                  </label>
                  <input
                    id="me-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="me-phone" className="block text-xs font-medium mb-1">
                    Public Phone
                  </label>
                  <input
                    id="me-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="me-country" className="block text-xs font-medium mb-1">
                    Country
                  </label>
                  <input
                    id="me-country"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="me-state" className="block text-xs font-medium mb-1">
                    State
                  </label>
                  <input
                    id="me-state"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="me-city" className="block text-xs font-medium mb-1">
                    City
                  </label>
                  <input
                    id="me-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="me-src" className="block text-xs font-medium mb-1">
                    Research Source
                  </label>
                  <select
                    id="me-src"
                    value={researchSource}
                    onChange={(e) => setResearchSource(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    {RESEARCH_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="me-prod" className="block text-xs font-medium mb-1">
                    Target Product/Service
                  </label>
                  <select
                    id="me-prod"
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {products.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="me-srcurl" className="block text-xs font-medium mb-1">
                  Source URL
                </label>
                <input
                  id="me-srcurl"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="me-notes" className="block text-xs font-medium mb-1">
                  Research Notes
                </label>
                <textarea
                  id="me-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                />
              </div>

              <Button type="submit" className="w-full">
                Save Buyer to CRM
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Spreadsheet Import */}
        <Card>
          <CardHeader>
            <CardTitle>Bulk Excel, CSV &amp; TSV Import</CardTitle>
            <CardDescription>
              Preview columns, map fields, detect duplicates, and block formula injection.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-dashed p-4 text-center">
              <FileSpreadsheet className="h-8 w-8 mx-auto text-indigo-600" aria-hidden="true" />
              <label
                htmlFor="import-file"
                className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload .xlsx or .csv
              </label>
              <input
                id="import-file"
                type="file"
                accept=".xlsx,.csv,.tsv"
                className="visually-hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFileUpload(f);
                }}
              />
            </div>

            <div>
              <label htmlFor="paste-tsv" className="block text-xs font-medium mb-1">
                Or Paste Tab-Separated / CSV Rows
              </label>
              <textarea
                id="paste-tsv"
                rows={4}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={'Company Name\tEmail\tCountry\nAcme Wellness\tinfo@acme.com\tUnited States'}
                className="w-full rounded-md border bg-background p-2.5 text-xs font-mono"
              />
              <Button size="sm" variant="outline" className="mt-2" onClick={() => void handlePastePreview()}>
                Preview Pasted Data
              </Button>
            </div>

            {preview && (
              <div className="space-y-3 border-t pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    Column Mapping ({preview.totalRows} row(s) detected)
                  </span>
                  <Button size="sm" onClick={() => void handleRunImport()}>
                    Run Import
                  </Button>
                </div>
                <div className="grid sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                  {preview.headers.map((h) => (
                    <div key={h} className="flex items-center gap-2 text-xs">
                      <span className="truncate w-28 font-medium" title={h}>
                        {h}
                      </span>
                      <select
                        aria-label={`Map column ${h}`}
                        value={mapping[h] || ''}
                        onChange={(e) => setMapping((m) => ({ ...m, [h]: e.target.value }))}
                        className="flex-1 rounded border bg-background px-2 py-1 text-xs"
                      >
                        {DB_TARGET_FIELDS.map((tf) => (
                          <option key={tf.value} value={tf.value}>
                            {tf.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {importReport && (
              <div className="rounded-lg border bg-muted/50 p-3 text-xs space-y-2">
                <p className="font-semibold">Import Report</p>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="success">Successful: {importReport.successful}</Badge>
                  <Badge variant="warning">Duplicate: {importReport.duplicate}</Badge>
                  <Badge variant="outline">Skipped: {importReport.skipped}</Badge>
                  <Badge variant="danger">Failed: {importReport.failed}</Badge>
                </div>
                {importReport.errors.slice(0, 5).map((err, i) => (
                  <p key={i} className="text-red-600">
                    Row {err.row}: {err.reason}
                  </p>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
