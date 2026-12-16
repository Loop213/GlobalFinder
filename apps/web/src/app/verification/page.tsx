'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { ShieldCheck, Phone } from 'lucide-react';

interface ValidationLog {
  _id: string;
  email: string;
  status: string;
  method: string;
  reason: string;
  confidence: number;
  verifiedAt: string;
  checks: { hasMxRecords: boolean; isDisposable: boolean; isRoleBased: boolean; isDuplicate: boolean };
}

export default function VerificationPage() {
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [emailResult, setEmailResult] = useState<ValidationLog | null>(null);
  const [phone, setPhone] = useState('');
  const [phoneCountry, setPhoneCountry] = useState('United States');
  const [phoneResult, setPhoneResult] = useState<{
    normalizedPhone?: string;
    extension?: string;
    country?: string;
    isValidFormat: boolean;
    note: string;
  } | null>(null);
  const [history, setHistory] = useState<ValidationLog[]>([]);

  const loadHistory = async () => {
    const { data } = await apiRequest<ValidationLog[]>('/verification/history');
    setHistory(data);
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleCheckEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data } = await apiRequest<ValidationLog>('/verification/email', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    setEmailResult(data);
    await loadHistory();
  };

  const handleBulkVerify = async () => {
    const { data } = await apiRequest<{ processed: number; summary: Record<string, number> }>(
      '/verification/bulk',
      { method: 'POST', body: JSON.stringify({}) }
    );
    toast({
      type: 'success',
      title: `Bulk verification complete (${data.processed} checked)`,
      description: `Validated: ${data.summary.validated}, Invalid: ${data.summary.invalid}, Risky: ${data.summary.risky}`,
    });
    await loadHistory();
  };

  const handleCheckPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data } = await apiRequest<typeof phoneResult>('/verification/phone', {
      method: 'POST',
      body: JSON.stringify({ phone, country: phoneCountry }),
    });
    setPhoneResult(data);
  };

  return (
    <AppShell
      title="Email & Phone Verification"
      subtitle="Syntax, domain, DNS MX, disposable, role-based, duplicate & E.164 phone checks"
      actions={
        <Button size="sm" onClick={() => void handleBulkVerify()}>
          <ShieldCheck className="h-4 w-4" /> Bulk Verify Unverified Buyers
        </Button>
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Single Email Verification</CardTitle>
            <CardDescription>
              MX verification confirms domain routing only — it never falsely claims individual mailbox proof.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleCheckEmail} className="flex gap-2">
              <input
                aria-label="Email address to verify"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="purchasing@buyer-company.com"
                className="flex-1 rounded-md border bg-background px-3 py-2 text-sm"
              />
              <Button type="submit">Validate</Button>
            </form>
            {emailResult && (
              <div className="rounded-lg border p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{emailResult.email}</span>
                  <Badge
                    variant={
                      emailResult.status === 'Validated'
                        ? 'success'
                        : emailResult.status === 'Invalid'
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {emailResult.status} ({emailResult.confidence}%)
                  </Badge>
                </div>
                <p className="text-muted-foreground">{emailResult.reason}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Badge variant="outline">MX: {emailResult.checks.hasMxRecords ? 'Yes' : 'No'}</Badge>
                  <Badge variant="outline">Role-Based: {emailResult.checks.isRoleBased ? 'Yes' : 'No'}</Badge>
                  <Badge variant="outline">Disposable: {emailResult.checks.isDisposable ? 'Yes' : 'No'}</Badge>
                  <Badge variant="outline">Duplicate: {emailResult.checks.isDuplicate ? 'Yes' : 'No'}</Badge>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>International Phone E.164 Normalizer</CardTitle>
            <CardDescription>Detects country calling codes, normalizes E.164, extracts extensions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleCheckPhone} className="grid sm:grid-cols-3 gap-2">
              <input
                aria-label="Phone number"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(713) 555-0192 ext 402"
                className="sm:col-span-2 rounded-md border bg-background px-3 py-2 text-sm"
              />
              <input
                aria-label="Country hint"
                value={phoneCountry}
                onChange={(e) => setPhoneCountry(e.target.value)}
                className="rounded-md border bg-background px-3 py-2 text-sm"
              />
              <Button type="submit" className="sm:col-span-3">
                <Phone className="h-4 w-4" /> Normalize &amp; Check Format
              </Button>
            </form>
            {phoneResult && (
              <div className="rounded-lg border p-3 text-xs space-y-1">
                <p>
                  <strong>E.164:</strong> {phoneResult.normalizedPhone || 'Unparseable'}{' '}
                  {phoneResult.extension ? `(ext. ${phoneResult.extension})` : ''}
                </p>
                <p>
                  <strong>Country:</strong> {phoneResult.country || 'Unknown'} •{' '}
                  <strong>Valid Format:</strong> {phoneResult.isValidFormat ? 'Yes' : 'No'}
                </p>
                <p className="text-muted-foreground">{phoneResult.note}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Email Validation Audit Log</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Validation history">
            <table className="w-full text-xs">
              <thead className="border-b bg-muted/40 text-left text-muted-foreground">
                <tr>
                  <th scope="col" className="p-3">Email</th>
                  <th scope="col" className="p-3">Status</th>
                  <th scope="col" className="p-3">Method</th>
                  <th scope="col" className="p-3">Reason</th>
                  <th scope="col" className="p-3">Verified Date</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {history.map((h) => (
                  <tr key={h._id}>
                    <td className="p-3 font-medium">{h.email}</td>
                    <td className="p-3">
                      <Badge variant={h.status === 'Validated' ? 'success' : h.status === 'Invalid' ? 'danger' : 'warning'}>
                        {h.status}
                      </Badge>
                    </td>
                    <td className="p-3">{h.method}</td>
                    <td className="p-3 text-muted-foreground">{h.reason}</td>
                    <td className="p-3">{formatDate(h.verifiedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </AppShell>
  );
}
