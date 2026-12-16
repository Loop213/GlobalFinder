'use client';

import React, { useEffect, useState } from 'react';
import { BUYER_CATEGORIES } from '@gbf/shared';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';
import { Sparkles, Check } from 'lucide-react';

interface BuyerItem {
  _id: string;
  companyName: string;
  country?: string;
  buyerType: string;
  leadScore: number;
  priority: string;
  aiClassification?: {
    buyerType: string;
    confidenceScore: number;
    classificationReason: string;
    recommendedAction: string;
    needsReview: boolean;
    evidence: string[];
  };
}

export default function AiClassificationPage() {
  const { toast } = useToast();
  const [buyers, setBuyers] = useState<BuyerItem[]>([]);
  const [products, setProducts] = useState<{ _id: string; name: string }[]>([]);
  const [productId, setProductId] = useState('');
  const [runningId, setRunningId] = useState('');

  const load = async () => {
    const [bRes, pRes] = await Promise.all([
      apiRequest<BuyerItem[]>('/buyers?limit=50'),
      apiRequest<{ _id: string; name: string }[]>('/products'),
    ]);
    setBuyers(bRes.data);
    setProducts(pRes.data);
    if (!productId && pRes.data.length > 0) setProductId(pRes.data[0]._id);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleClassify = async (buyerId: string) => {
    setRunningId(buyerId);
    try {
      await apiRequest('/ai/classify', {
        method: 'POST',
        body: JSON.stringify({ buyerId, productId: productId || undefined }),
      });
      toast({ type: 'success', title: 'Gemini AI classification complete' });
      await load();
    } finally {
      setRunningId('');
    }
  };

  const handleManualReview = async (buyerId: string, buyerType: string) => {
    await apiRequest(`/ai/classify/${buyerId}/review`, {
      method: 'POST',
      body: JSON.stringify({ buyerType, needsReview: false }),
    });
    toast({ type: 'success', title: `Reviewed and confirmed as ${buyerType}` });
    await load();
  };

  return (
    <AppShell
      title="AI Buyer Classification & Lead Scoring"
      subtitle="Strict evidence-grounded classification — insufficient evidence is flagged Needs Review"
      actions={
        <select
          aria-label="Select product context for classification"
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
          className="rounded-md border bg-card px-3 py-1.5 text-xs"
        >
          <option value="">Default Product Context</option>
          {products.map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>
      }
    >
      <div className="space-y-4">
        {buyers.map((b) => (
          <Card key={b._id}>
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle>{b.companyName}</CardTitle>
                  <Badge variant="info">{b.buyerType}</Badge>
                  <Badge variant="outline">Score: {b.leadScore}/100 ({b.priority})</Badge>
                  {b.aiClassification?.needsReview && <Badge variant="warning">Needs Review</Badge>}
                </div>
                <CardDescription className="mt-1">{b.country || 'Unknown country'}</CardDescription>
              </div>
              <Button
                size="sm"
                disabled={runningId === b._id}
                onClick={() => void handleClassify(b._id)}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {runningId === b._id ? 'Analyzing...' : 'Classify with AI'}
              </Button>
            </CardHeader>
            <CardContent className="text-xs space-y-2">
              {b.aiClassification ? (
                <>
                  <p>
                    <strong>Reason:</strong> {b.aiClassification.classificationReason}
                  </p>
                  <p className="text-indigo-600">
                    <strong>Recommended Action:</strong> {b.aiClassification.recommendedAction}
                  </p>
                  {b.aiClassification.evidence?.length > 0 && (
                    <p className="text-muted-foreground">
                      <strong>Evidence:</strong> {b.aiClassification.evidence.join(' | ')}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-muted-foreground">Not yet classified by AI.</p>
              )}
              <div className="flex items-center gap-2 pt-2 border-t">
                <span className="font-medium">Manual Override:</span>
                <select
                  aria-label={`Override category for ${b.companyName}`}
                  defaultValue={b.buyerType}
                  onChange={(e) => void handleManualReview(b._id, e.target.value)}
                  className="rounded border bg-background px-2 py-1 text-xs"
                >
                  {BUYER_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                {b.aiClassification?.needsReview && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleManualReview(b._id, b.buyerType)}
                  >
                    <Check className="h-3.5 w-3.5" /> Approve Current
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
