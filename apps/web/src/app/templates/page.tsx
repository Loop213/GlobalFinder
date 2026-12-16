'use client';

import React, { useEffect, useState } from 'react';
import { EMAIL_TEMPLATE_TYPES } from '@gbf/shared';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';
import { Sparkles, Trash2 } from 'lucide-react';

interface TemplateItem {
  _id: string;
  name: string;
  templateType: string;
  language: string;
  tone: string;
  length: string;
  subject: string;
  bodyText: string;
}

export default function TemplatesPage() {
  const { toast } = useToast();
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [buyers, setBuyers] = useState<{ _id: string; companyName: string }[]>([]);
  const [products, setProducts] = useState<{ _id: string; name: string }[]>([]);

  const [name, setName] = useState('');
  const [templateType, setTemplateType] = useState<string>(EMAIL_TEMPLATE_TYPES[0]);
  const [language, setLanguage] = useState('English');
  const [tone, setTone] = useState<'professional' | 'consultative' | 'concise' | 'warm'>('professional');
  const [length, setLength] = useState<'short' | 'medium' | 'detailed'>('medium');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [sampleBuyerId, setSampleBuyerId] = useState('');
  const [sampleProductId, setSampleProductId] = useState('');

  const load = async () => {
    const [tRes, bRes, pRes] = await Promise.all([
      apiRequest<TemplateItem[]>('/campaigns/templates'),
      apiRequest<{ _id: string; companyName: string }[]>('/buyers?limit=20'),
      apiRequest<{ _id: string; name: string }[]>('/products'),
    ]);
    setTemplates(tRes.data);
    setBuyers(bRes.data);
    setProducts(pRes.data);
    if (!sampleBuyerId && bRes.data[0]) setSampleBuyerId(bRes.data[0]._id);
    if (!sampleProductId && pRes.data[0]) setSampleProductId(pRes.data[0]._id);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAiGenerate = async () => {
    if (!sampleBuyerId) {
      toast({ type: 'warning', title: 'Add at least one buyer to generate a personalized preview' });
      return;
    }
    const { data } = await apiRequest<{ subject: string; bodyText: string; source: string }>(
      '/ai/generate-email',
      {
        method: 'POST',
        body: JSON.stringify({
          buyerId: sampleBuyerId,
          productId: sampleProductId || undefined,
          templateType,
          language,
          tone,
          length,
        }),
      }
    );
    setSubject(data.subject);
    setBodyText(data.bodyText);
    toast({ type: 'success', title: 'Generated editable outreach preview' });
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/campaigns/templates', {
      method: 'POST',
      body: JSON.stringify({ name, templateType, language, tone, length, subject, bodyText }),
    });
    toast({ type: 'success', title: 'Email template saved' });
    setName('');
    setSubject('');
    setBodyText('');
    await load();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/campaigns/templates/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <AppShell
      title="Email Templates & AI Generator"
      subtitle="Craft compliant B2B outreach templates in multiple languages, tones, and lengths"
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>AI Outreach Writer &amp; Template Builder</CardTitle>
            <CardDescription>
              Use tokens like <code>{'{{companyName}}'}</code>, <code>{'{{contactName}}'}</code>,{' '}
              <code>{'{{productName}}'}</code> or generate via Gemini AI.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveTemplate} className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tpl-name" className="block text-xs font-medium mb-1">
                    Template Name *
                  </label>
                  <input
                    id="tpl-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="US Wholesale Intro"
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="tpl-type" className="block text-xs font-medium mb-1">
                    Template Category
                  </label>
                  <select
                    id="tpl-type"
                    value={templateType}
                    onChange={(e) => setTemplateType(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    {EMAIL_TEMPLATE_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="tpl-lang" className="block text-xs font-medium mb-1">Language</label>
                  <input
                    id="tpl-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full rounded-md border bg-background px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="tpl-tone" className="block text-xs font-medium mb-1">Tone</label>
                  <select
                    id="tpl-tone"
                    value={tone}
                    onChange={(e) => setTone(e.target.value as typeof tone)}
                    className="w-full rounded-md border bg-background px-2.5 py-1.5 text-sm"
                  >
                    <option value="professional">Professional</option>
                    <option value="consultative">Consultative</option>
                    <option value="concise">Concise</option>
                    <option value="warm">Warm</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="tpl-len" className="block text-xs font-medium mb-1">Length</label>
                  <select
                    id="tpl-len"
                    value={length}
                    onChange={(e) => setLength(e.target.value as typeof length)}
                    className="w-full rounded-md border bg-background px-2.5 py-1.5 text-sm"
                  >
                    <option value="short">Short</option>
                    <option value="medium">Medium</option>
                    <option value="detailed">Detailed</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-2.5">
                <select
                  aria-label="Sample buyer for AI preview"
                  value={sampleBuyerId}
                  onChange={(e) => setSampleBuyerId(e.target.value)}
                  className="flex-1 rounded border bg-background px-2 py-1 text-xs"
                >
                  <option value="">Select Sample Buyer</option>
                  {buyers.map((b) => (
                    <option key={b._id} value={b._id}>{b.companyName}</option>
                  ))}
                </select>
                <select
                  aria-label="Sample product for AI preview"
                  value={sampleProductId}
                  onChange={(e) => setSampleProductId(e.target.value)}
                  className="flex-1 rounded border bg-background px-2 py-1 text-xs"
                >
                  <option value="">Select Product</option>
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>{p.name}</option>
                  ))}
                </select>
                <Button size="sm" variant="outline" onClick={() => void handleAiGenerate()}>
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" /> AI Draft
                </Button>
              </div>

              <div>
                <label htmlFor="tpl-subj" className="block text-xs font-medium mb-1">Subject *</label>
                <input
                  id="tpl-subj"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="tpl-body" className="block text-xs font-medium mb-1">Message Body *</label>
                <textarea
                  id="tpl-body"
                  required
                  rows={7}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  className="w-full rounded-md border bg-background p-3 text-sm"
                />
              </div>

              <Button type="submit" className="w-full">Save Template</Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-3">
          {templates.map((t) => (
            <Card key={t._id}>
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle>{t.name}</CardTitle>
                  <div className="flex gap-1.5 mt-1">
                    <Badge variant="info">{t.templateType}</Badge>
                    <Badge variant="outline">{t.language}</Badge>
                    <Badge variant="outline">{t.tone}</Badge>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Delete template ${t.name}`}
                  onClick={() => void handleDelete(t._id)}
                  className="rounded p-1.5 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </CardHeader>
              <CardContent className="text-xs space-y-1.5">
                <p><strong>Subject:</strong> {t.subject}</p>
                <p className="text-muted-foreground whitespace-pre-line line-clamp-4">{t.bodyText}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
