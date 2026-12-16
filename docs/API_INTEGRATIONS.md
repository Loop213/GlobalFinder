# API Integrations & External Credential Guide

Global Buyer Finder AI never commits API secrets and never invents fake buyer results when external services are unconfigured or fail.

## 1. Google Gemini AI (`GEMINI_API_KEY`)
- **Purpose**: Buyer classification, search keyword generation, and personalized B2B outreach email drafting.
- **Configuration**: Set `GEMINI_API_KEY` in `apps/api/.env` or configure an org-specific encrypted key in **Integrations → Google Gemini AI**.
- **Fallback**: When absent, keyword/email endpoints use deterministic templates and buyer classification uses strict evidence rules flagging records as `Needs Review` / `Unknown` when evidence is insufficient.

## 2. Google OAuth 2.0 & Gmail API (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`)
- **Purpose**: Google Sign-In and connecting an organization's Gmail mailbox for drafts, outreach campaigns, and reply/bounce thread syncing.
- **Scopes Requested**:
  - `https://www.googleapis.com/auth/gmail.send`
  - `https://www.googleapis.com/auth/gmail.compose`
  - `https://www.googleapis.com/auth/gmail.readonly`
  - `https://www.googleapis.com/auth/userinfo.email`
- **Security**: Access & refresh tokens are encrypted at rest with AES-256-GCM using `ENCRYPTION_KEY`.
- **Redirect URIs**: Configure `http://localhost:4000/api/v1/integrations/gmail/callback` (and production equivalent) in Google Cloud Console.

## 3. Authorized B2B Discovery Providers
Each organization can store encrypted credentials via **Integrations** (or fall back to server env vars):
- **Google Places API** (`GOOGLE_PLACES_API_KEY`) — requires Google Cloud billing & Places API (New) enabled.
- **Google Programmable Search** (`GOOGLE_CSE_API_KEY`, `GOOGLE_CSE_CX`) — requires Custom Search JSON API & Search Engine ID.
- **Apollo.io API** (`APOLLO_API_KEY`) — requires active Apollo API plan.
- **Hunter.io API** (`HUNTER_API_KEY`) — requires Hunter API key for domain search.
- **ZeroBounce Email Verification** (`ZEROBOUNCE_API_KEY`) — optional mailbox-level verification; without it, validation runs syntax + domain + DNS MX + disposable + role-based + duplicate checks and explicitly notes that MX checks do not prove individual mailbox existence.

## 4. Storage (`STORAGE_DRIVER`)
- `local` (default dev): stores files under `apps/api/uploads/<organizationId>/`.
- `cloudinary`: set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
- `s3`: configure S3-compatible bucket variables in `.env`.
