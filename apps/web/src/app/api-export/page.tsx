'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { apiRequest } from '@/lib/api';

interface ProviderStatus {
  providerKey: string;
  displayName: string;
  isEnabled: boolean;
  hasKey: boolean;
  keyPreview: string;
  rateLimitPerMinute: number;
  monthlyCreditLimit: number;
  monthlyCreditsUsed: number;
  lastError?: string | null;
}

export default function ApiExportPage() {
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<ProviderStatus[]>('/integrations/providers')
      .then((res) => setProviders(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load providers'));
  }, []);

  return (
    <AppShell
      title="API Export"
      subtitle="Automated programmatic buyer discovery via authorized B2B data adapters"
      actions={
        <Link
          href="/discovery"
          className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
        >
          Launch Discovery Search
        </Link>
      }
    >
      {error && (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">
            {error} — Provider configuration requires Organization Admin or Integrations permission.
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {providers.map((p) => (
          <Card key={p.providerKey}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>{p.displayName}</CardTitle>
                <Badge variant={p.isEnabled && p.hasKey ? 'success' : 'outline'}>
                  {p.isEnabled && p.hasKey ? 'Active' : 'Not Configured'}
                </Badge>
              </div>
              <CardDescription>Adapter key: {p.providerKey}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <p>
                <strong>Rate limit:</strong> {p.rateLimitPerMinute} req/min
              </p>
              <p>
                <strong>Monthly credits:</strong> {p.monthlyCreditsUsed} / {p.monthlyCreditLimit}
              </p>
              {p.lastError && <p className="text-red-600">Last error: {p.lastError}</p>}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Compliance &amp; Fallback Policy</CardTitle>
          <CardDescription>
            Global Buyer Finder AI never scrapes gated sources, bypasses CAPTCHAs, or fabricates records.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3 text-sm">
          <Link href="/integrations" className="text-indigo-600 underline">
            Configure Encrypted Provider Keys
          </Link>
          <span>•</span>
          <Link href="/manual-export" className="text-indigo-600 underline">
            Open Manual Research &amp; Excel Import
          </Link>
        </CardContent>
      </Card>
    </AppShell>
  );
}
