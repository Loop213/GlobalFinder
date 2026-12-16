'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/utils';

export default function AdminDashboardPage() {
  const { toast } = useToast();
  const [auditLogs, setAuditLogs] = useState<
    { _id: string; action: string; resourceType: string; actorEmail?: string; status: string; createdAt: string }[]
  >([]);
  const [apiLogs, setApiLogs] = useState<
    { _id: string; providerKey: string; operation: string; creditsUsed: number; status: string; createdAt: string }[]
  >([]);
  const [failedJobs, setFailedJobs] = useState<{ id: string; queue: string; error: string; failedAt: string }[]>([]);
  const [suppressed, setSuppressed] = useState<{ _id: string; email?: string; domain?: string; reason: string }[]>([]);
  const [sub, setSub] = useState<{ plan: string; status: string } | null>(null);
  const [newSupEmail, setNewSupEmail] = useState('');

  const load = async () => {
    try {
      const [aRes, uRes, fRes, sRes, subRes] = await Promise.all([
        apiRequest<typeof auditLogs>('/admin/audit-logs'),
        apiRequest<typeof apiLogs>('/admin/api-usage'),
        apiRequest<typeof failedJobs>('/admin/failed-jobs'),
        apiRequest<typeof suppressed>('/admin/suppression'),
        apiRequest<typeof sub>('/admin/subscription'),
      ]);
      setAuditLogs(aRes.data);
      setApiLogs(uRes.data);
      setFailedJobs(fRes.data);
      setSuppressed(sRes.data);
      setSub(subRes.data);
    } catch {
      // Handled gracefully if non-admin visits page
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAddSuppression = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupEmail.trim()) return;
    await apiRequest('/admin/suppression', {
      method: 'POST',
      body: JSON.stringify({ email: newSupEmail.trim(), reason: 'manual_opt_out' }),
    });
    setNewSupEmail('');
    toast({ type: 'success', title: 'Added to suppression list' });
    await load();
  };

  return (
    <AppShell
      title="Administration & Governance"
      subtitle="Server-authorized audit logs, API telemetry, failed worker jobs, suppression lists & subscription"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Subscription Plan</p>
            <p className="text-xl font-bold capitalize mt-1">{sub?.plan || 'growth'}</p>
            <Badge variant="success" className="mt-1">{sub?.status || 'active'}</Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Suppressed Contacts</p>
            <p className="text-xl font-bold mt-1">{suppressed.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Failed Background Jobs</p>
            <p className="text-xl font-bold mt-1">{failedJobs.length}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Suppression List (Opt-Outs &amp; Bounces)</CardTitle>
            <CardDescription>Automatically blocked from all individual &amp; campaign sends</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={handleAddSuppression} className="flex gap-2">
              <input
                aria-label="Email to suppress"
                type="email"
                value={newSupEmail}
                onChange={(e) => setNewSupEmail(e.target.value)}
                placeholder="optout@domain.com"
                className="flex-1 rounded border bg-background px-3 py-1.5 text-xs"
              />
              <Button size="sm" type="submit">Suppress</Button>
            </form>
            <ul className="divide-y max-h-48 overflow-y-auto text-xs">
              {suppressed.map((s) => (
                <li key={s._id} className="py-2 flex justify-between">
                  <span>{s.email || s.domain}</span>
                  <Badge variant="danger">{s.reason}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent API Usage Telemetry</CardTitle>
          </CardHeader>
          <CardContent className="max-h-64 overflow-y-auto p-0">
            <table className="w-full text-xs">
              <thead className="border-b bg-muted/40 text-left text-muted-foreground">
                <tr>
                  <th scope="col" className="p-2.5">Provider</th>
                  <th scope="col" className="p-2.5">Operation</th>
                  <th scope="col" className="p-2.5">Status</th>
                  <th scope="col" className="p-2.5">Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {apiLogs.map((l) => (
                  <tr key={l._id}>
                    <td className="p-2.5 font-medium">{l.providerKey}</td>
                    <td className="p-2.5">{l.operation}</td>
                    <td className="p-2.5">{l.status}</td>
                    <td className="p-2.5">{l.creditsUsed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Security &amp; Compliance Audit Trail</CardTitle>
        </CardHeader>
        <CardContent className="max-h-72 overflow-y-auto p-0">
          <table className="w-full text-xs">
            <thead className="border-b bg-muted/40 text-left text-muted-foreground">
              <tr>
                <th scope="col" className="p-3">Action</th>
                <th scope="col" className="p-3">Resource</th>
                <th scope="col" className="p-3">Actor</th>
                <th scope="col" className="p-3">Status</th>
                <th scope="col" className="p-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {auditLogs.map((log) => (
                <tr key={log._id}>
                  <td className="p-3 font-medium">{log.action}</td>
                  <td className="p-3">{log.resourceType}</td>
                  <td className="p-3">{log.actorEmail || '—'}</td>
                  <td className="p-3">
                    <Badge variant={log.status === 'success' ? 'success' : 'danger'}>
                      {log.status}
                    </Badge>
                  </td>
                  <td className="p-3">{formatDate(log.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </AppShell>
  );
}
