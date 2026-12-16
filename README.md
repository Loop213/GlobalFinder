# Global Buyer Finder AI — International B2B Lead Generation & Export Management Platform

Production-ready, multi-tenant SaaS application for discovering international B2B buyers, validating business contact data, classifying prospects with Google Gemini AI, and executing compliant Gmail OAuth outreach campaigns.

## Key Capabilities

- **Multi-Tenant Auth & RBAC**: JWT access/refresh tokens, Google Sign-In, email verification, password reset, GDPR account deletion, and 6-role server-side permissions (`super_admin`, `org_admin`, `bd_manager`, `research_exec`, `sales_exec`, `viewer`).
- **Products & Services**: Supports both physical export products (MOQ, HS code, pricing, catalogues) and professional services (IT recruitment, US staffing, outsourcing).
- **International Buyer Discovery & API Export**: Cascading Country → State → City search, Gemini keyword generation, pluggable authorized adapters (Google Places, Google CSE, Apollo, Hunter) with caching, rate limiting, credit tracking, and zero synthetic data fallback.
- **Manual Research & Excel/CSV Import**: Downloadable `.xlsx` template, CSV/XLSX/TSV preview & column mapping, formula-injection neutralization, public website extractor, duplicate checks, and import reports.
- **Verification & Deduplication**: Syntax, domain, DNS MX, disposable, role-based, duplicate, and optional external API validation (never falsely claiming individual mailbox existence from MX checks alone), E.164 phone normalization (`libphonenumber-js`), and exact/fuzzy merge workflows.
- **Gemini AI Classification & 0–100 Lead Scoring**: Evidence-grounded classification (`Unknown` / `Needs Review` fallback when evidence is insufficient) and customizable 6-factor lead scoring breakdown.
- **Gmail OAuth 2.0 Campaigns**: AES-256-GCM encrypted OAuth tokens, minimum scopes, 11-step campaign builder, approval gate, idempotent BullMQ workers, suppression lists, one-click HMAC unsubscribe, and reply/bounce sync.
- **Analytics & Admin**: 13 live KPI cards, 7 charts/timelines, multi-sheet Excel exports, audit logs, API usage logs, failed jobs, and subscription quotas.

## Project Structure

- `packages/shared` — Shared TypeScript enums, RBAC permission matrices, and constants
- `apps/api` — Express.js + Mongoose + BullMQ + Redis REST API (`/api/v1`) and Swagger (`/api-docs`)
- `apps/web` — Next.js App Router + Tailwind CSS + Shadcn UI + Recharts frontend
- `docs/` — [ARCHITECTURE.md](./docs/ARCHITECTURE.md), [API_INTEGRATIONS.md](./docs/API_INTEGRATIONS.md), [DEPLOYMENT.md](./docs/DEPLOYMENT.md)

## Quick Start (Local Development)

1. **Install dependencies & build shared package**
   ```bash
   npm install
   npm run build -w packages/shared
   ```

2. **Configure environment files**
   ```bash
   cp .env.example apps/api/.env
   cp .env.example apps/web/.env.local
   ```
   Ensure MongoDB is running (or start MongoDB + Redis via Docker):
   ```bash
   docker compose up -d mongodb redis
   ```

3. **Seed explicit fictional demo workspace (optional)**
   ```bash
   npm run seed
   ```
   Demo login: `admin@demo-buyerfinder.example.com` / `DemoPass123!`
   *(All seeded records are explicitly flagged `isDemo: true` and use `.example.com` fictional businesses.)*

4. **Run API, Worker, and Frontend**
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:3000`
   - REST API: `http://localhost:4000/api/v1`
   - OpenAPI / Swagger UI: `http://localhost:4000/api-docs`

## Testing

- **Backend Jest Integration Suite** (uses MongoDB Memory Server and mocked external APIs):
  ```bash
  npm test
  ```
- **Type-Check & Production Build**:
  ```bash
  npm run lint
  npm run build
  ```
- **Playwright E2E Tests** (requires frontend running on port 3000):
  ```bash
  npx playwright install chromium
  npm run test:e2e
  ```
