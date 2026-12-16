'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { LEAD_STATUSES } from '@gbf/shared';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { ShieldCheck, Sparkles, Send } from 'lucide-react';

interface BuyerDetailPayload {
  buyer: {
    _id: string;
    buyerCode: string;
    companyName: string;
    contactName?: string;
    designation?: string;
    email?: string;
    emailStatus: string;
    emailValidationReason?: string;
    phone?: string;
    normalizedPhone?: string;
    website?: string;
    country?: string;
    state?: string;
    city?: string;
    industry?: string;
    buyerType: string;
    description?: string;
    leadScore: number;
    priority: string;
    leadStatus: string;
    scoreBreakdown: Record<string, number>;
    relevanceEvidence: string[];
    aiClassification?: {
      buyerType: string;
      confidenceScore: number;
      classificationReason: string;
      recommendedAction: string;
      needsReview: boolean;
    };
    notes: { authorName: string; content: string; createdAt: string }[];
    isDemo?: boolean;
  };
  sources: { _id: string; dataProvider: string; researchSource?: string; sourceUrl?: string; collectedAt: string }[];
  emailHistory: { _id: string; subject: string; status: string; sentAt?: string; createdAt: string; errorMessage?: string }[];
}

export default function BuyerDetailsPage() {
  const params = useParams<{ id: string }>();
  const { toast } = useToast();
  const [detail, setDetail] = useState<BuyerDetailPayload | null>(null);
  const [noteText, setNoteText] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  const load = useCallback(async () => {
    const { data } = await apiRequest<BuyerDetailPayload>(`/buyers/${params.id}`);
    setDetail(data);
  }, [params.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleStatusChange = async (leadStatus: string) => {
    await apiRequest(`/buyers/${params.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ leadStatus }),
    });
    toast({ type: 'success', title: `Status updated to ${leadStatus}` });
    await load();
  };

  const handleVerifyEmail = async () => {
    if (!detail?.buyer.email) return;
    const { data } = await apiRequest<{ status: string; reason: string }>('/verification/email', {
      method: 'POST',
      body: JSON.stringify({ email: detail.buyer.email, buyerId: params.id }),
    });
    toast({ type: 'info', title: `Email Status: ${data.status}`, description: data.reason });
    await load();
  };

  const handleClassifyAI = async () => {
    const { data } = await apiRequest<{ leadScore: number; priority: string }>('/ai/classify', {
      method: 'POST',
      body: JSON.stringify({ buyerId: params.id }),
    });
    toast({
      type: 'success',
      title: `AI Score: ${data.leadScore}/100 (${data.priority})`,
    });
    await load();
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    await apiRequest(`/buyers/${params.id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ content: noteText }),
    });
    setNoteText('');
    await load();
  };

  const handleGenerateEmail = async () => {
    const { data } = await apiRequest<{ subject: string; bodyText: string }>('/ai/generate-email', {
      method: 'POST',
      body: JSON.stringify({ buyerId: params.id }),
    });
    setEmailSubject(data.subject);
    setEmailBody(data.bodyText);
  };

  const handleSendOrDraft = async (mode: 'send' | 'draft') => {
    try {
      await apiRequest('/campaigns/send-individual', {
        method: 'POST',
        body: JSON.stringify({
          buyerId: params.id,
          subject: emailSubject,
          bodyText: emailBody,
          mode,
        }),
      });
      toast({
        type: 'success',
        title: mode === 'draft' ? 'Saved Gmail Draft' : 'Email sent via Gmail',
      });
      await load();
    } catch (err) {
      toast({
        type: 'error',
        title: 'Outreach error',
        description: err instanceof Error ? err.message : 'Check Gmail integration',
      });
    }
  };

  if (!detail) {
    return (
      <AppShell title="Buyer Profile">
        <div className="h-48 rounded-xl border bg-muted/40 animate-pulse" />
      </AppShell>
    );
  }

  const { buyer } = detail;

  return (
    <AppShell
      title={buyer.companyName}
      subtitle={`${buyer.buyerCode} • ${[buyer.city, buyer.country].filter(Boolean).join(', ')}`}
      actions={
        <div className="flex items-center gap-2">
          <select
            aria-label="Update buyer CRM status"
            value={buyer.leadStatus}
            onChange={(e) => void handleStatusChange(e.target.value)}
            className="rounded-md border bg-card px-2.5 py-1.5 text-xs font-medium"
          >
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <Button size="sm" variant="outline" onClick={() => void handleVerifyEmail()}>
            <ShieldCheck className="h-3.5 w-3.5" /> Verify Email
          </Button>
          <Button size="sm" onClick={() => void handleClassifyAI()}>
            <Sparkles className="h-3.5 w-3.5" /> AI Classify &amp; Score
          </Button>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <CardTitle>Business &amp; Contact Information</CardTitle>
              <div className="flex gap-2">
                <Badge variant="info">{buyer.buyerType}</Badge>
                <Badge variant={buyer.leadScore >= 80 ? 'success' : 'outline'}>
                  Score: {buyer.leadScore}/100 ({buyer.priority})
                </Badge>
                {buyer.isDemo && <Badge variant="warning">Demo Record</Badge>}
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Contact Person</p>
              <p className="font-medium">{buyer.contactName || 'Not Available'}</p>
              <p className="text-xs text-muted-foreground">{buyer.designation || ''}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Email ({buyer.emailStatus})</p>
              <p className="font-medium">{buyer.email || 'Not Available'}</p>
              {buyer.emailValidationReason && (
                <p className="text-xs text-muted-foreground">{buyer.emailValidationReason}</p>
              )}
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Phone</p>
              <p className="font-medium">{buyer.normalizedPhone || buyer.phone || 'Not Available'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Website</p>
              <p className="font-medium truncate">{buyer.website || 'Not Available'}</p>
            </div>
            {buyer.relevanceEvidence?.length > 0 && (
              <div className="sm:col-span-2">
                <p className="text-xs font-semibold mb-1">Collected Relevance Evidence</p>
                <ul className="list-disc pl-4 text-xs text-muted-foreground space-y-1">
                  {buyer.relevanceEvidence.map((ev, idx) => (
                    <li key={idx}>{ev}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Lead Score Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle>Lead Score Breakdown</CardTitle>
            <CardDescription>Prospect relevance only — not guaranteed purchasing intent</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {Object.entries(buyer.scoreBreakdown || {}).map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <span className="capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                <span className="font-semibold">{v} pts</span>
              </div>
            ))}
            {buyer.aiClassification && (
              <div className="mt-3 border-t pt-3 space-y-1">
                <p className="font-semibold">AI Classification Rationale</p>
                <p className="text-muted-foreground">{buyer.aiClassification.classificationReason}</p>
                <p className="text-indigo-600">{buyer.aiClassification.recommendedAction}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Outreach Composer & Communication Timeline */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Quick Outreach &amp; AI Draft</CardTitle>
              <CardDescription>Generate with Gemini AI and send or save draft via Gmail</CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => void handleGenerateEmail()}>
              <Sparkles className="h-3.5 w-3.5" /> AI Write
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            <input
              aria-label="Email subject"
              placeholder="Subject..."
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            />
            <textarea
              aria-label="Email body"
              rows={6}
              placeholder="Write or AI-generate outreach message..."
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              className="w-full rounded-md border bg-background p-3 text-sm"
            />
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => void handleSendOrDraft('draft')}>
                Save Gmail Draft
              </Button>
              <Button size="sm" onClick={() => void handleSendOrDraft('send')}>
                <Send className="h-3.5 w-3.5" /> Send via Gmail
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notes, Source Provenance &amp; Email Timeline</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddNote} className="flex gap-2">
              <input
                aria-label="Add CRM note"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add research or call note..."
                className="flex-1 rounded-md border bg-background px-3 py-1.5 text-sm"
              />
              <Button type="submit" size="sm">Add Note</Button>
            </form>

            <div className="space-y-2 max-h-40 overflow-y-auto">
              {buyer.notes.map((n, i) => (
                <div key={i} className="rounded border p-2 text-xs">
                  <div className="flex justify-between text-muted-foreground">
                    <span>{n.authorName}</span>
                    <span>{formatDate(n.createdAt)}</span>
                  </div>
                  <p className="mt-1">{n.content}</p>
                </div>
              ))}
            </div>

            <div className="border-t pt-3">
              <p className="text-xs font-semibold mb-2">Email History ({detail.emailHistory.length})</p>
              {detail.emailHistory.length === 0 ? (
                <p className="text-xs text-muted-foreground">No outreach recorded yet.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {detail.emailHistory.map((h) => (
                    <li key={h._id} className="flex justify-between border-b pb-1">
                      <span className="truncate max-w-[240px]">{h.subject}</span>
                      <Badge variant={h.status === 'replied' ? 'success' : h.status === 'bounced' ? 'danger' : 'outline'}>
                        {h.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
