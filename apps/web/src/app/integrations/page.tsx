'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';
import { Mail, KeyRound } from 'lucide-react';

interface ProviderCfg {
  providerKey: string;
  displayName: string;
  isEnabled: boolean;
  hasKey: boolean;
  keyPreview: string;
  rateLimitPerMinute: number;
  monthlyCreditLimit: number;
  monthlyCreditsUsed: number;
}

export default function IntegrationsPage() {
  const { toast } = useToast();
  const [gmail, setGmail] = useState<{
    connected: boolean;
    email?: string;
    oauthConfigured: boolean;
    scopes: string[];
  } | null>(null);
  const [providers, setProviders] = useState<ProviderCfg[]>([]);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, { apiKey: string; secondarySecret: string; isEnabled: boolean }>>({});

  const load = async () => {
    const [gRes, pRes] = await Promise.all([
      apiRequest<typeof gmail>('/integrations/gmail/status'),
      apiRequest<ProviderCfg[]>('/integrations/providers').catch(() => ({ data: [] as ProviderCfg[] })),
    ]);
    setGmail(gRes.data);
    setProviders(pRes.data);
    const drafts: typeof keyDrafts = {};
    for (const p of pRes.data) {
      drafts[p.providerKey] = { apiKey: '', secondarySecret: '', isEnabled: p.isEnabled };
    }
    setKeyDrafts(drafts);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleConnectGmail = async () => {
    try {
      const { data } = await apiRequest<{ url: string }>('/integrations/gmail/auth-url');
      window.location.href = data.url;
    } catch (err) {
      toast({
        type: 'error',
        title: 'OAuth configuration required',
        description: err instanceof Error ? err.message : 'Configure GOOGLE_CLIENT_ID on backend',
      });
    }
  };

  const handleDisconnectGmail = async () => {
    await apiRequest('/integrations/gmail/disconnect', { method: 'POST' });
    toast({ type: 'info', title: 'Gmail disconnected' });
    await load();
  };

  const handleSaveProvider = async (providerKey: string) => {
    const draft = keyDrafts[providerKey];
    await apiRequest(`/integrations/providers/${providerKey}`, {
      method: 'PUT',
      body: JSON.stringify({
        isEnabled: draft.isEnabled,
        apiKey: draft.apiKey || undefined,
        secondarySecret: draft.secondarySecret || undefined,
      }),
    });
    toast({ type: 'success', title: 'Provider credentials encrypted & saved' });
    await load();
  };

  return (
    <AppShell
      title="Integrations & API Credentials"
      subtitle="Gmail OAuth 2.0 connection and AES-256-GCM encrypted provider keys (never exposed to frontend)"
    >
      {/* Gmail OAuth */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              <CardTitle>Gmail API (Google OAuth 2.0)</CardTitle>
              <Badge variant={gmail?.connected ? 'success' : 'outline'}>
                {gmail?.connected ? `Connected: ${gmail.email}` : 'Disconnected'}
              </Badge>
            </div>
            <CardDescription className="mt-1">
              Minimum scopes: gmail.send, gmail.compose, gmail.readonly, userinfo.email. No account rotation.
            </CardDescription>
          </div>
          {gmail?.connected ? (
            <Button variant="destructive" size="sm" onClick={() => void handleDisconnectGmail()}>
              Disconnect Gmail
            </Button>
          ) : (
            <Button size="sm" onClick={() => void handleConnectGmail()}>
              Connect Gmail OAuth
            </Button>
          )}
        </CardHeader>
        {!gmail?.oauthConfigured && (
          <CardContent className="text-xs text-amber-600 dark:text-amber-400">
            Note: Set <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in backend{' '}
            <code>.env</code> to enable live Google OAuth consent flow.
          </CardContent>
        )}
      </Card>

      {/* API Providers */}
      <div className="grid gap-4 md:grid-cols-2">
        {providers.map((p) => {
          const draft = keyDrafts[p.providerKey] || { apiKey: '', secondarySecret: '', isEnabled: p.isEnabled };
          return (
            <Card key={p.providerKey}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                    <CardTitle>{p.displayName}</CardTitle>
                  </div>
                  <Badge variant={p.hasKey && p.isEnabled ? 'success' : 'outline'}>
                    {p.hasKey ? `Saved (${p.keyPreview})` : 'No Key Saved'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <label className="inline-flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={draft.isEnabled}
                    onChange={(e) =>
                      setKeyDrafts((d) => ({
                        ...d,
                        [p.providerKey]: { ...draft, isEnabled: e.target.checked },
                      }))
                    }
                  />
                  Enable Provider
                </label>
                <div>
                  <label htmlFor={`key-${p.providerKey}`} className="block font-medium mb-1">
                    API Key (leave blank to keep existing)
                  </label>
                  <input
                    id={`key-${p.providerKey}`}
                    type="password"
                    value={draft.apiKey}
                    onChange={(e) =>
                      setKeyDrafts((d) => ({
                        ...d,
                        [p.providerKey]: { ...draft, apiKey: e.target.value },
                      }))
                    }
                    placeholder="Enter new secret API key..."
                    className="w-full rounded border bg-background px-2.5 py-1.5"
                  />
                </div>
                {p.providerKey === 'google_cse' && (
                  <div>
                    <label htmlFor={`cx-${p.providerKey}`} className="block font-medium mb-1">
                      Search Engine ID (CX)
                    </label>
                    <input
                      id={`cx-${p.providerKey}`}
                      value={draft.secondarySecret}
                      onChange={(e) =>
                        setKeyDrafts((d) => ({
                          ...d,
                          [p.providerKey]: { ...draft, secondarySecret: e.target.value },
                        }))
                      }
                      className="w-full rounded border bg-background px-2.5 py-1.5"
                    />
                  </div>
                )}
                <Button size="sm" onClick={() => void handleSaveProvider(p.providerKey)}>
                  Save Encrypted Credentials
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </AppShell>
  );
}
