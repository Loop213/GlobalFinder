'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';
import { CheckCircle2, Pause, Play, Send, StopCircle } from 'lucide-react';

interface CampaignItem {
  _id: string;
  name: string;
  status: string;
  subject: string;
  metrics: {
    totalRecipients: number;
    queued: number;
    sent: number;
    failed: number;
    bounced: number;
    replied: number;
    unsubscribed: number;
  };
}

export default function CampaignsPage() {
  const { toast } = useToast();
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [products, setProducts] = useState<{ _id: string; name: string }[]>([]);
  const [buyers, setBuyers] = useState<
    { _id: string; companyName: string; email?: string; emailStatus: string; leadStatus: string }[]
  >([]);
  const [templates, setTemplates] = useState<{ _id: string; name: string; subject: string; bodyText: string }[]>([]);
  const [files, setFiles] = useState<{ _id: string; originalName: string }[]>([]);

  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [productId, setProductId] = useState('');
  const [selectedBuyers, setSelectedBuyers] = useState<string[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [attachmentIds, setAttachmentIds] = useState<string[]>([]);
  const [dailyLimit, setDailyLimit] = useState(50);
  const [followUpEnabled, setFollowUpEnabled] = useState(true);
  const [followUpDays, setFollowUpDays] = useState(4);

  const load = async () => {
    const [cRes, pRes, bRes, tRes, fRes] = await Promise.all([
      apiRequest<CampaignItem[]>('/campaigns'),
      apiRequest<{ _id: string; name: string }[]>('/products'),
      apiRequest<typeof buyers>('/buyers?limit=100'),
      apiRequest<typeof templates>('/campaigns/templates'),
      apiRequest<typeof files>('/files'),
    ]);
    setCampaigns(cRes.data);
    setProducts(pRes.data);
    setBuyers(bRes.data);
    setTemplates(tRes.data);
    setFiles(fRes.data);
    if (!productId && pRes.data[0]) setProductId(pRes.data[0]._id);
  };

  useEffect(() => {
    void load();
  }, []);

  const qualifiedBuyers = buyers.filter(
    (b) => b.email && b.emailStatus !== 'Invalid' && !['Unsubscribed', 'Not Interested'].includes(b.leadStatus)
  );

  const handleCreateCampaign = async () => {
    try {
      const { data } = await apiRequest<{ eligibleCount: number; excludedCount: number }>(
        '/campaigns',
        {
          method: 'POST',
          body: JSON.stringify({
            name,
            productId,
            templateId: templateId || undefined,
            buyerIds: selectedBuyers,
            subject,
            bodyText,
            attachmentIds,
            sendingLimits: {
              dailyLimit,
              delayBetweenEmailsSec: 30,
              respectRecipientTimezone: true,
              sendWindowStartHour: 8,
              sendWindowEndHour: 18,
            },
            followUpConfig: {
              enabled: followUpEnabled,
              delayDays: followUpDays,
              bodyText: followUpEnabled
                ? 'Following up briefly on my previous note. Let me know if you would like our wholesale pricing.'
                : undefined,
            },
          }),
        }
      );
      toast({
        type: 'success',
        title: 'Campaign draft created',
        description: `${data.eligibleCount} eligible recipient(s) queued for approval.`,
      });
      setStep(1);
      setName('');
      setSelectedBuyers([]);
      await load();
    } catch (err) {
      toast({
        type: 'error',
        title: 'Campaign creation failed',
        description: err instanceof Error ? err.message : 'Error',
      });
    }
  };

  const handleCampaignAction = async (id: string, action: 'approve' | 'start' | 'pause' | 'resume' | 'cancel') => {
    try {
      await apiRequest(`/campaigns/${id}/${action}`, { method: 'POST' });
      toast({ type: 'success', title: `Campaign ${action} succeeded` });
      await load();
    } catch (err) {
      toast({
        type: 'error',
        title: `Cannot ${action} campaign`,
        description: err instanceof Error ? err.message : 'Error',
      });
    }
  };

  return (
    <AppShell
      title="Email Campaign Builder & Controls"
      subtitle="Multi-step campaign creation with suppression checks, approval gate, and idempotent BullMQ delivery"
    >
      {/* Campaign Wizard */}
      <Card>
        <CardHeader>
          <CardTitle>Create Outreach Campaign (Step {step} of 4)</CardTitle>
          <CardDescription>
            Invalid emails &amp; suppressed contacts are automatically excluded. Campaigns require approval before sending.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {step === 1 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="camp-name" className="block text-xs font-medium mb-1">
                  1. Campaign Name *
                </label>
                <input
                  id="camp-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Q1 US Wellness Wholesalers"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="camp-prod" className="block text-xs font-medium mb-1">
                  2. Select Product or Service *
                </label>
                <select
                  id="camp-prod"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                >
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>{p.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  3–4. Select Eligible Buyers ({qualifiedBuyers.length} eligible; invalid/suppressed excluded)
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedBuyers(qualifiedBuyers.map((b) => b._id))}
                >
                  Select All Eligible
                </Button>
              </div>
              <div className="max-h-56 overflow-y-auto rounded-lg border divide-y">
                {qualifiedBuyers.map((b) => (
                  <label key={b._id} className="flex items-center justify-between p-2.5 text-xs hover:bg-muted/40">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedBuyers.includes(b._id)}
                        onChange={(e) =>
                          setSelectedBuyers((prev) =>
                            e.target.checked
                              ? [...prev, b._id]
                              : prev.filter((id) => id !== b._id)
                          )
                        }
                      />
                      <span className="font-medium">{b.companyName}</span>
                      <span className="text-muted-foreground">({b.email})</span>
                    </span>
                    <Badge variant={b.emailStatus === 'Validated' ? 'success' : 'outline'}>
                      {b.emailStatus}
                    </Badge>
                  </label>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="camp-tpl" className="block text-xs font-medium mb-1">
                    5. Load Template (Optional)
                  </label>
                  <select
                    id="camp-tpl"
                    value={templateId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setTemplateId(id);
                      const tpl = templates.find((t) => t._id === id);
                      if (tpl) {
                        setSubject(tpl.subject);
                        setBodyText(tpl.bodyText);
                      }
                    }}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="">Write Custom Message</option>
                    {templates.map((t) => (
                      <option key={t._id} value={t._id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="camp-files" className="block text-xs font-medium mb-1">
                    7. Attach Catalogue PDF
                  </label>
                  <select
                    id="camp-files"
                    value={attachmentIds[0] || ''}
                    onChange={(e) => setAttachmentIds(e.target.value ? [e.target.value] : [])}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="">No Attachment</option>
                    {files.map((f) => (
                      <option key={f._id} value={f._id}>{f.originalName}</option>
                    ))}
                  </select>
                </div>
              </div>
              <input
                aria-label="Campaign email subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject (supports {{companyName}}, {{productName}})"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
              <textarea
                aria-label="Campaign email body"
                rows={5}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Personalized message..."
                className="w-full rounded-md border bg-background p-3 text-sm"
              />
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3 text-xs">
              <div className="rounded-lg border bg-muted/40 p-3 space-y-1">
                <p><strong>8–9. Preview &amp; Compliance Check</strong></p>
                <p>Campaign: {name} • Recipients Selected: {selectedBuyers.length}</p>
                <p>Subject: {subject}</p>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="camp-limit" className="block font-medium mb-1">Daily Sending Limit</label>
                  <input
                    id="camp-limit"
                    type="number"
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(Number(e.target.value))}
                    className="w-full rounded border bg-background px-2.5 py-1.5"
                  />
                </div>
                <label className="flex items-center gap-2 pt-5">
                  <input
                    type="checkbox"
                    checked={followUpEnabled}
                    onChange={(e) => setFollowUpEnabled(e.target.checked)}
                  />
                  Auto Follow-up (stops on reply/unsub)
                </label>
                {followUpEnabled && (
                  <div>
                    <label htmlFor="camp-fup" className="block font-medium mb-1">Follow-up Delay (Days)</label>
                    <input
                      id="camp-fup"
                      type="number"
                      value={followUpDays}
                      onChange={(e) => setFollowUpDays(Number(e.target.value))}
                      className="w-full rounded border bg-background px-2.5 py-1.5"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-between pt-2">
            <Button
              variant="outline"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              Previous
            </Button>
            {step < 4 ? (
              <Button
                disabled={(step === 1 && (!name || !productId)) || (step === 2 && selectedBuyers.length === 0)}
                onClick={() => setStep((s) => s + 1)}
              >
                Next Step
              </Button>
            ) : (
              <Button onClick={() => void handleCreateCampaign()}>
                Create Campaign Draft
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Campaign List */}
      <div className="space-y-3">
        {campaigns.map((c) => (
          <Card key={c._id}>
            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-semibold text-sm">{c.name}</h2>
                  <Badge variant={c.status === 'running' ? 'success' : c.status === 'approved' ? 'info' : 'outline'}>
                    {c.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Recipients: {c.metrics.totalRecipients} • Sent: {c.metrics.sent} • Replied:{' '}
                  {c.metrics.replied} • Bounced: {c.metrics.bounced}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {c.status === 'draft' && (
                  <Button size="sm" variant="outline" onClick={() => void handleCampaignAction(c._id, 'approve')}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </Button>
                )}
                {['approved', 'paused'].includes(c.status) && (
                  <Button
                    size="sm"
                    onClick={() =>
                      void handleCampaignAction(c._id, c.status === 'paused' ? 'resume' : 'start')
                    }
                  >
                    {c.status === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                    {c.status === 'paused' ? 'Resume' : 'Start'}
                  </Button>
                )}
                {c.status === 'running' && (
                  <Button size="sm" variant="outline" onClick={() => void handleCampaignAction(c._id, 'pause')}>
                    <Pause className="h-3.5 w-3.5" /> Pause
                  </Button>
                )}
                {!['completed', 'cancelled'].includes(c.status) && (
                  <Button size="sm" variant="destructive" onClick={() => void handleCampaignAction(c._id, 'cancel')}>
                    <StopCircle className="h-3.5 w-3.5" /> Cancel
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
