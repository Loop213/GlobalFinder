'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { LEAD_STATUSES } from '@gbf/shared';
import { AppShell } from '@/components/AppShell';
import { Badge } from '@/components/ui/Card';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';

interface PipelineBuyer {
  _id: string;
  companyName: string;
  contactName?: string;
  country?: string;
  leadScore: number;
  priority: string;
  leadStatus: string;
}

const PIPELINE_STAGES = LEAD_STATUSES.slice(0, 11);

export default function PipelinePage() {
  const { toast } = useToast();
  const [buyers, setBuyers] = useState<PipelineBuyer[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);

  const load = async () => {
    const { data } = await apiRequest<PipelineBuyer[]>('/buyers?limit=100');
    setBuyers(data);
  };

  useEffect(() => {
    void load();
  }, []);

  const moveBuyer = async (buyerId: string, nextStatus: string) => {
    setBuyers((prev) =>
      prev.map((b) => (b._id === buyerId ? { ...b, leadStatus: nextStatus } : b))
    );
    await apiRequest(`/buyers/${buyerId}`, {
      method: 'PATCH',
      body: JSON.stringify({ leadStatus: nextStatus }),
    });
    toast({ type: 'success', title: `Moved lead to ${nextStatus}` });
  };

  return (
    <AppShell
      title="CRM Kanban Pipeline"
      subtitle="Drag and drop buyer cards or use the stage selector for keyboard accessibility"
    >
      <div className="flex gap-4 overflow-x-auto pb-4">
        {PIPELINE_STAGES.map((stage) => {
          const cards = buyers.filter((b) => b.leadStatus === stage);
          return (
            <section
              key={stage}
              aria-label={`${stage} stage`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragId) {
                  void moveBuyer(dragId, stage);
                  setDragId(null);
                }
              }}
              className="w-72 shrink-0 rounded-xl border bg-muted/40 p-3 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wide">{stage}</h2>
                <Badge variant="outline">{cards.length}</Badge>
              </div>
              <div className="space-y-2.5 min-h-[200px]">
                {cards.map((b) => (
                  <div
                    key={b._id}
                    draggable
                    onDragStart={() => setDragId(b._id)}
                    className="rounded-lg border bg-card p-3 shadow-sm cursor-grab active:cursor-grabbing space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/buyers/${b._id}`}
                        className="text-sm font-semibold text-indigo-600 hover:underline leading-tight"
                      >
                        {b.companyName}
                      </Link>
                      <Badge variant={b.leadScore >= 80 ? 'success' : 'outline'}>
                        {b.leadScore}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {b.contactName || 'No contact'} • {b.country || 'Global'}
                    </p>
                    <select
                      aria-label={`Change stage for ${b.companyName}`}
                      value={b.leadStatus}
                      onChange={(e) => void moveBuyer(b._id, e.target.value)}
                      className="w-full rounded border bg-background px-2 py-1 text-xs"
                    >
                      {LEAD_STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </AppShell>
  );
}
