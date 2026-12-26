# PocketPartner

An installable, mobile-first Progressive Web App (PWA) designed as a private, proactive partner-and-fatherhood coach for a single primary user, paired with a zero-login **Drop Box** link for his partner (Laura).

## Architecture

- **Framework:** Next.js 15+ (App Router, TypeScript, Tailwind CSS)
- **Database & Auth:** Supabase PostgreSQL + Supabase Auth + RLS (wired directly to the pre-provisioned 9-table schema)
- **AI Engine:** Official `@google/genai` SDK (Interactions API, structured JSON outputs)
  - `GEMINI_COACH_MODEL=gemini-helium` — Morning Briefs (`thinking_level: "low"`) and Debrief Coach (`thinking_level: "medium"`)
  - `GEMINI_FAST_MODEL=gemini-3.5-flash-lite` — Card Swaps and Vault Quick-Capture auto-tagging (`thinking_level: "minimal"`)
- **PWA & Push:** Web App Manifest (`app/manifest.ts`), Service Worker (`public/sw.js`), and VAPID Web Push (`web-push`)

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your credentials:
   ```bash
   cp .env.example .env.local
   ```
3. Generate VAPID keys for Web Push (one-time):
   ```bash
   npx web-push generate-vapid-keys
   ```
   Copy the output into `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`.
4. Run locally:
   ```bash
   npm run dev
   ```
5. Run typecheck, unit tests, and production build:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

## Cloud Deployment (Vercel Hobby — $0/mo)

1. Connect this GitHub repository to a Vercel project.
2. Add all variables from `.env.example` in **Vercel Project Settings -> Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `GEMINI_COACH_MODEL` (`gemini-helium`)
   - `GEMINI_FAST_MODEL` (`gemini-3.5-flash-lite`)
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT` (`mailto:owner@pocketpartner.local`)
   - `CRON_SECRET` (generate a strong random string, e.g. `openssl rand -hex 32`)
   - `NEXT_PUBLIC_APP_URL` (your deployed `https://your-app.vercel.app`)
3. Deploy from `main`. Note: this repo intentionally omits sub-hourly `vercel.json` cron entries to stay compatible with Vercel Hobby.

## External Cron Setup (`cron-job.org`)

Create two free cron jobs at [cron-job.org](https://cron-job.org) with the header:

```http
Authorization: Bearer <YOUR_CRON_SECRET>
```

1. **Daily Morning Brief Generation**
   - **URL:** `https://your-app.vercel.app/api/cron/morning-brief`
   - **Method:** `GET`
   - **Schedule:** Daily at `06:30` (`Australia/Melbourne`)
2. **Discreet Push Dispatcher**
   - **URL:** `https://your-app.vercel.app/api/cron/dispatch-push`
   - **Method:** `GET`
   - **Schedule:** Every `15` minutes (`*/15 * * * *`)
   - Enforces at most 2 discreet pushes per day (`morning_ping` + `transition_ping`) and cleans up expired `410 Gone` subscriptions automatically.
