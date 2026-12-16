'use client';

import React from 'react';
import Link from 'next/link';
import {
  Globe2,
  Sparkles,
  ShieldCheck,
  Send,
  FileSpreadsheet,
  BarChart3,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { DottedGlobeBackground } from '@/components/DottedGlobeBackground';

const FEATURES = [
  {
    icon: Globe2,
    title: 'Authorized International Discovery',
    desc: 'Country-to-state-to-city buyer discovery via Google Places, Google Search, Apollo, Hunter, or structured manual research.',
  },
  {
    icon: ShieldCheck,
    title: 'Multi-Layer Email & Phone Validation',
    desc: 'Syntax, domain, DNS MX, disposable, role-based, duplicate checks, and E.164 phone normalization without false mailbox claims.',
  },
  {
    icon: Sparkles,
    title: 'Gemini AI Evidence-First Scoring',
    desc: 'Strict evidence-backed buyer classification (Importer, Wholesaler, Wellness Store, IT Staffing, etc.) and 0–100 lead scoring.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Manual Research & Excel Import/Export',
    desc: 'Downloadable .xlsx templates, column-mapped CSV/XLSX/TSV import previews, duplicate merge, and formula-safe exports.',
  },
  {
    icon: Send,
    title: 'Compliant Gmail OAuth Campaigns',
    desc: 'Encrypted OAuth 2.0 tokens, approval gates, BullMQ idempotent delivery, catalogue attachments, and automatic reply/opt-out stops.',
  },
  {
    icon: BarChart3,
    title: 'Multi-Tenant RBAC & Live Analytics',
    desc: '6-role permissions, strict organization isolation, audit logs, and live MongoDB pipeline, funnel, and API cost analytics.',
  },
];

export default function LandingPage() {
  return (
    <div className="relative min-h-screen bg-background text-foreground flex flex-col">
      <DottedGlobeBackground scale={0.42} opacityClass="opacity-85 dark:opacity-95" />
      <header className="sticky top-0 z-30 border-b bg-card/80 backdrop-blur">
        <div className="mx-auto max-w-7xl flex h-16 items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-bold text-lg">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white text-sm">
              GB
            </span>
            <span>Global Buyer Finder AI</span>
          </Link>
          <nav aria-label="Landing navigation" className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium hover:bg-accent"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Start Free Workspace
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1">
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border bg-indigo-50 dark:bg-indigo-950/60 px-3.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            International B2B Lead Generation &amp; Export Management SaaS
          </div>
          <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl max-w-4xl mx-auto">
            Discover, Validate &amp; Convert{' '}
            <span className="text-indigo-600 dark:text-indigo-400">International B2B Buyers</span>
          </h1>
          <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto">
            Built for manufacturers, exporters, wholesalers, and IT staffing agencies. Combine
            authorized API discovery, manual research, DNS/MX validation, Gemini AI classification,
            and compliant Gmail outreach in one multi-tenant CRM.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              Create Organization Account
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-lg border bg-card px-6 py-3 text-sm font-semibold hover:bg-accent"
            >
              Sign In / Demo Mode
            </Link>
          </div>

          <div className="mt-10 flex flex-wrap justify-center gap-6 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              GDPR &amp; CAN-SPAM Opt-Out Built-In
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              AES-256-GCM Encrypted Credentials
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              No Fake Data on API Failure
            </span>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="rounded-xl border bg-card p-6 shadow-sm">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-600 dark:text-indigo-400">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="mt-4 text-base font-semibold">{f.title}</h2>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t bg-card py-8 text-center text-xs text-muted-foreground">
        <p>Global Buyer Finder AI — Production B2B Export Intelligence &amp; Outreach Platform</p>
      </footer>
    </div>
  );
}
