'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { RefreshCw } from 'lucide-react';

interface EmailLog {
  _id: string;
  recipientEmail: string;
  subject: string;
  status: string;
  sentAt?: string;
  repliedAt?: string;
  bouncedAt?: string;
  createdAt: string;
  buyerId?: { companyName?: string };
}

export default function CampaignReportsPage() {
  const { toast } = useToast();
  const [history, setHistory] = useState<EmailLog[]>([]);
  const [kpis, setKpis] = useState<Record<string, number> | null>(null);

  const load = async () => {
    const [hRes, rRes] = await Promise.all([
      apiRequest<EmailLog[]>('/campaigns/email-history'),
      apiRequest<{ kpis: Record<string, number> }>('/analytics/reports'),
    ]);
    setHistory(hRes.data);
    setKpis(rRes.data.kpis);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleGmailSync = async () => {
    try {
      const { data } = await apiRequest<{
        checkedThreads: number;
        repliesDetected: number;
        bouncesDetected: number;
      }>('/integrations/gmail/sync', { method: 'POST' });
      toast({
        type: 'success',
        title: 'Gmail thread sync complete',
        description: `Checked ${data.checkedThreads} threads: ${data.repliesDetected} replies, ${data.bouncesDetected} bounces.`,
      });
      await load();
    } catch (err) {
      toast({
        type: 'error',
        title: 'Sync unavailable',
        description: err instanceof Error ? err.message : 'Connect Gmail first',
      });
    }
  };

  return (
    <AppShell
      title="Campaign Reports & Email History"
      subtitle="Verified provider-backed delivery, reply, and bounce tracking"
      actions={
        <Button size="sm" variant="outline" onClick={() => void handleGmailSync()}>
          <RefreshCw className="h-3.5 w-3.5" /> Sync Gmail Replies &amp; Bounces
        </Button>
      }
    >
      {kpis && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Verification Success Rate</p>
              <p className="text-2xl font-bold mt-1">{kpis.verificationSuccessRate}%</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Campaign Reply Rate</p>
              <p className="text-2xl font-bold mt-1">{kpis.campaignReplyRate}%</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Bounce Rate</p>
              <p className="text-2xl font-bold mt-1">{kpis.bounceRate}%</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Client Conversion Rate</p>
              <p className="text-2xl font-bold mt-1">{kpis.clientConversionRate}%</p>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Communication History</CardTitle>
          <CardDescription>
            Statuses distinguish queued, sent, failed, bounced, and replied without guessing unverified reads.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Email history">
            <table className="w-full text-xs">
              <thead className="border-b bg-muted/40 text-left text-muted-foreground">
                <tr>
                  <th scope="col" className="p-3">Company / Recipient</th>
                  <th scope="col" className="p-3">Subject</th>
                  <th scope="col" className="p-3">Status</th>
                  <th scope="col" className="p-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-muted-foreground">
                      No email outreach recorded yet.
                    </td>
                  </tr>
                ) : (
                  history.map((h) => (
                    <tr key={h._id}>
                      <td className="p-3">
                        <div className="font-medium">{h.buyerId?.companyName || '—'}</div>
                        <div className="text-muted-foreground">{h.recipientEmail}</div>
                      </td>
                      <td className="p-3">{h.subject}</td>
                      <td className="p-3">
                        <Badge
                          variant={
                            h.status === 'replied'
                              ? 'success'
                              : h.status === 'bounced' || h.status === 'failed'
                                ? 'danger'
                                : 'info'
                          }
                        >
                          {h.status}
                        </Badge>
                      </td>
                      <td className="p-3">{formatDate(h.sentAt || h.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </AppShell>
  );
}
