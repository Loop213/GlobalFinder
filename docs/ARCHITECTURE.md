# Global Buyer Finder AI — System Architecture, Schemas & Roadmap

## 1. High-Level System Architecture

```mermaid
flowchart TB
  subgraph Client["Frontend (Next.js App Router + Tailwind + Shadcn UI)"]
    UI["Pages: Dashboard, Discovery, API Export, Manual Export, CRM, Kanban, Campaigns, Analytics, Admin"]
    API_Client["Typed REST Client (JWT + Refresh Token + CSRF Header)"]
  end

  subgraph Backend["API Tier (Node.js + Express + TypeScript)"]
    Auth["Auth & RBAC Middleware (JWT, Google OAuth, 6 Roles, Org Isolation)"]
    Controllers["Versioned REST Controllers (/api/v1/*) + Zod Validation + Swagger"]
    Services["Domain Services: Discovery, Verification, Dedup, Gemini AI, Lead Scoring, Excel/CSV, Gmail"]
    Adapters["Authorized Provider Adapters: Google Places, Google CSE, Apollo, Hunter, Custom"]
  end

  subgraph Async["Background Processing (BullMQ + Redis)"]
    Q_Search["search-jobs Queue"]
    Q_Verify["email-verification Queue"]
    Q_Campaign["campaign-outreach Queue (Idempotent Jobs)"]
  end

  subgraph Data["Persistence & External Services"]
    Mongo["MongoDB Atlas (22 Collections, Compound Org Indexes)"]
    Redis["Redis (BullMQ, Rate Limits, Provider Cache)"]
    Storage["Storage Adapter (Local / S3 / Cloudinary)"]
    Gemini["Google Gemini API"]
    Gmail["Gmail API (OAuth 2.0 AES-256-GCM Encrypted Tokens)"]
  end

  UI --> API_Client --> Auth --> Controllers --> Services
  Services --> Adapters
  Services --> Mongo
  Services --> Redis
  Services --> Storage
  Services --> Gemini
  Services --> Gmail
  Controllers --> Q_Search & Q_Verify & Q_Campaign
  Q_Search & Q_Verify & Q_Campaign --> Mongo
```

## 2. Multi-Tenant & Security Architecture

- **Organization Isolation**: Every tenant-owned collection carries `organizationId` (indexed). Every controller and service extracts `req.auth.organizationId` from the verified JWT—never trusting client-supplied `organizationId` except for `Super Admin` cross-org administration.
- **Role-Based Access Control (RBAC)**:
  1. `super_admin`: Platform-wide tenant, subscription, system log, and provider governance.
  2. `org_admin`: Organization users, roles, encrypted API keys, scoring rules, retention, exports.
  3. `bd_manager`: Product profiles, discovery campaigns, campaign approval/start/pause, merges, exports.
  4. `research_exec`: Discovery searches, manual buyer research, Excel/CSV imports, website extraction, classification review.
  5. `sales_exec`: CRM pipeline updates, notes, individual outreach drafts/sends, follow-ups.
  6. `viewer`: Read-only access to dashboards, buyers, and reports.
- **Secrets & Token Encryption**: Gmail OAuth refresh/access tokens and API provider keys are encrypted at rest with AES-256-GCM (`ENCRYPTION_KEY`) and never returned to frontend clients (masked previews only).
- **Spreadsheet Formula Injection Prevention**: Both import and export sanitize leading `=`, `+`, `-`, `@`, `\t`, `\r` characters to prevent CSV/Excel formula injection.
- **NoSQL Injection & XSS**: Zod schema validation strips unknown/operator keys (`$gt`, `$ne`, etc.), Helmet CSP/headers, express-rate-limit, and strict CORS allowlist.

## 3. Database Collections (22 MongoDB Collections)

1. `Users` — Identity, bcrypt password hash, Google OAuth ID, email verification, password reset tokens, org & role refs.
2. `Organizations` — Company profile, compliance settings (CAN-SPAM/GDPR opt-out footer, retention days), custom scoring rules, demo-mode flag.
3. `Roles` — Granular permission matrix for the 6 system roles + custom overrides.
4. `Products` — Physical products & services, HS codes, MOQ, price range, USPs, target countries/buyer categories, catalogues.
5. `Companies` — Normalized company entities (`normalizedDomain`, `normalizedName`, country/state/city, deduplication anchors).
6. `Buyers` — Core lead/contact records (`organizationId`, `companyId`, `productId`, email, E.164 phone, validation status, AI classification, 0–100 lead score breakdown, CRM pipeline status, `isDemo`).
7. `BuyerSources` — Provenance ledger per buyer (provider, source URL, external ID, raw excerpt, collected/verified timestamps).
8. `SearchJobs` — Discovery run state (`queued`, `running`, `completed`, `cancelled`, `failed`), filters, Gemini keywords, credit usage.
9. `SearchResults` — Individual candidate records linked to a `SearchJob` with duplicate/imported flags.
10. `EmailValidations` — Audit record of syntax, domain, MX, disposable, role-based, optional API verification, confidence & timestamp.
11. `EmailTemplates` — Reusable & AI-assisted templates (intro, wholesale, catalogue, IT staffing, follow-ups, meeting invite).
12. `Campaigns` — Multi-step outreach campaigns, approval gate, sending limits, timezone, schedule, status (`draft`, `approved`, `running`, `paused`, `completed`, `cancelled`).
13. `CampaignRecipients` — Per-recipient idempotency key (`campaignId:buyerId:step`), state, scheduled/sent timestamps, step tracking.
14. `EmailHistory` — Full communication timeline (`queued`, `sent`, `failed`, `bounced`, `replied`), provider message ID, attachments.
15. `SuppressionLists` — Org-scoped unsubscribed, bounced, and do-not-contact emails/domains with reason and timestamp.
16. `Attachments` — Product catalogues, company profiles, price sheets, brochures with MIME/size validation and storage key.
17. `ApiProviders` — Encrypted org/system API credentials, rate limits, monthly credit quotas, active status.
18. `ApiUsageLogs` — Per-call telemetry (provider, endpoint, credits, estimated cost USD, latency, status).
19. `Activities` — CRM & dashboard activity feed.
20. `Notifications` — In-app user notifications (job completion, bounces, replies, campaign state).
21. `AuditLogs` — Immutable security & compliance trail (auth, role changes, exports, deletes, merges, campaign approvals).
22. `Subscriptions` — Organization plan tier, quotas, billing status, feature flags.

## 4. Folder Structure

```text
transport/
├── package.json
├── docker-compose.yml
├── .env.example
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API_INTEGRATIONS.md
│   └── DEPLOYMENT.md
├── packages/
│   └── shared/                 # Shared TypeScript types, enums, Zod contracts, constants
└── apps/
    ├── api/                    # Express.js + Mongoose + BullMQ + Workers + Jest tests
    │   ├── src/
    │   │   ├── config/         # env, db, redis, swagger, logger
    │   │   ├── middleware/     # auth, rbac, rateLimit, validate, errorHandler, upload
    │   │   ├── models/         # 22 Mongoose schemas & indexes
    │   │   ├── providers/      # Pluggable discovery adapters (Google Places, CSE, Apollo, Hunter)
    │   │   ├── services/       # AI, verification, dedup, scoring, excel/csv, gmail, storage, audit
    │   │   ├── workers/        # BullMQ workers & idempotent job processors
    │   │   ├── routes/         # /api/v1/* REST endpoints
    │   │   ├── scripts/        # Seed script (explicitly labeled demo data + system roles)
    │   │   ├── app.ts
    │   │   ├── server.ts
    │   │   └── worker.ts
    │   └── tests/              # Jest + Supertest + mongodb-memory-server test suites
    └── web/                    # Next.js App Router + Tailwind + Shadcn UI + Playwright
        ├── src/
        │   ├── app/            # All 21+ SaaS routes
        │   ├── components/     # Sidebar, ThemeToggle, ToastRegion, DataTable, Charts, Modals
        │   ├── lib/            # API client, auth context, formatters
        │   └── types/
        └── e2e/                # Playwright E2E tests
```

## 5. Phased Implementation Roadmap

- **Phase 1**: Monorepo, shared types, 22 MongoDB models, JWT/Google Auth, RBAC, org isolation, Swagger.
- **Phase 2**: Product/Service profiles, Buyer Database & CRM, Kanban drag-and-drop pipeline, Notes/Tags/Audit trail.
- **Phase 3**: Manual research module, ExcelJS template download, CSV/TSV/XLSX upload with preview, column mapping, validation & import report, formula injection defense.
- **Phase 4**: Pluggable API provider architecture (Google Places, Google CSE, Apollo, Hunter), credential encryption, caching, rate limits, search jobs with cancel/history, public website extractor.
- **Phase 5**: Email validation (syntax, domain, DNS/MX, disposable, role-based, optional verification API, bulk queue), E.164 phone normalization (`libphonenumber-js`), exact/fuzzy deduplication & merge workflow.
- **Phase 6**: Gemini AI classification (strict evidence-grounded JSON, `Unknown`/`Needs Review` fallback), keyword generator, email generator, configurable 0–100 lead scoring breakdown.
- **Phase 7**: Gmail OAuth 2.0 integration, attachment/catalogue management, multi-step campaign builder, idempotent BullMQ workers, reply/bounce/unsubscribe auto-stop.
- **Phase 8**: Dashboard & Analytics (Recharts + live DB aggregations, demo-vs-live separation), ExcelJS multi-sheet exports, Admin panel (users, providers, logs, failed jobs, retention, subscriptions).
- **Phase 9**: Jest automated test suite, Playwright E2E suite, Docker Compose, deployment guides.
