# 10 — Executable Launch Verification & Supabase Audit Log (`rccgmzp.com`)

> [!NOTE]
> Checks marked `[x]` reflect verified local builds, automated tests, and read-only **Supabase (`rccg-mzp` / `pealdguwxukufodoupbp`)** audits completed in Micro-Phases 5A–5B.
> All live domain, TLS, DNS, Vercel production, Zoho Mail, Resend delivery, and Qservers cancellation items remain `[ ] Pending Cutover` until execution of [09-cutover-runbook.md](file:///c:/Users/HP/Desktop/CLIENT%20PROJECTS/rccgmzp/docs/09-cutover-runbook.md).

---

## 1. Pre-Cutover Readiness & Automated Verification (`[x]` Verified)

| Status | Verification Area | Exact Observed Result / Reference |
| :---: | :--- | :--- |
| `[x]` | **Repository Pushed to Remote** | `https://github.com/Adezb/rccgmzp` (`main` branch synced prior to Micro-Phase 5B). |
| `[x]` | **Static Analysis & Production Build** | `npm.cmd run typecheck` (`tsc --noEmit`), `npm.cmd run lint` (`eslint .`), and `npm.cmd run build` (`next build`, 9/9 static pages, zero fetch errors) exited `0`. |
| `[x]` | **Vitest Unit & Live Supabase RLS/GRANT Suite** | `npm.cmd run test`: **6/6 test files passed, 36/36 tests passed** (`testimony`, `event-gallery`, `sermon`, `pastoral`, `pulpit-pdf`, `supabase-rls-grants` against `pealdguwxukufodoupbp`). |
| `[x]` | **Playwright E2E (`360×800` & `1440×900`)** | `npm.cmd run test:e2e`: **17 passed, 1 skipped** (intentional `mobile-360` skip for desktop-only admin smoke), **0 failed**, zero browser console/page errors across public routes, forms, admin CMS, client-side `@react-pdf/renderer` Pulpit PDF download, `/admin/inbox`, and `/api/admin/logout`. |
| `[x]` | **Live Database Zero-Residue Audit** | Read-only SQL audit across `sermons`, `events`, `gallery_items`, `testimonies`, `prayer_requests`, `contact_messages`, `admin_profiles`, `auth.users`, and `private.rate_limits` confirmed **`0` `[E2E-TEST]` / ephemeral test rows**. |
| `[x]` | **Secret Hygiene & Tracked Config** | Zero credentials or `.env*` secrets committed to tracked repository files (`.env.local` gitignored). |

---

## 2. Final Read-Only Supabase MCP Audit (`pealdguwxukufodoupbp`)

Audited **read-only** via Supabase MCP (`list_tables`, `get_advisors`) on **December 7, 2026 (`11:47 UTC`)** with zero schema modifications applied (`0001_initial_schema` left untouched).

### 2.1 Live Schema & RLS Table Inventory (`supabase/list_tables`)

| Schema.Table | RLS Enabled | Observed Row Count | Role Boundary Summary (ADR-0002) |
| :--- | :---: | :---: | :--- |
| `private.rate_limits` | `true` | `0` | Schema revoked from `PUBLIC, anon, authenticated`; `service_role` only via `check_rate_limit`. |
| `public.admin_profiles` | `true` | `1` | Zero `anon` privileges; authenticated self-select & `super_admin` CRUD. |
| `public.sermons` | `true` | `2` | Public published `SELECT` for `anon`; full CRUD for active admins. |
| `public.events` | `true` | `0` | Public published `SELECT` for `anon`; full CRUD for active admins. |
| `public.gallery_items` | `true` | `0` | Public published `SELECT` for `anon`; full CRUD for active admins. |
| `public.testimonies` | `true` | `0` | `anon` `INSERT` only (zero `anon` `SELECT`); public feed served via `get_public_testimonies` RPC. |
| `public.prayer_requests` | `true` | `0` | `anon` `INSERT` only (zero `anon` `SELECT`); confidential pastoral inbox for admins. |
| `public.contact_messages` | `true` | `0` | `anon` `INSERT` only (zero `anon` `SELECT`); confidential pastoral inbox for admins. |

### 2.2 Security Advisor Audit (`supabase/get_advisors`, `type: "security"`)

| Lint Code | Severity | Count | Finding & Target | Assessment & Remediation Reference |
| :--- | :---: | :---: | :--- | :--- |
| `rls_enabled_no_policy` | `INFO` | `1` | Table `private.rate_limits` has RLS enabled with no policies. | **Expected Defense-in-Depth:** `SCHEMA private` is completely revoked from `PUBLIC, anon, authenticated`, so RLS without permissive policies guarantees default-deny while allowing `service_role` bypass via `check_rate_limit`. Ref: [Lint 0008](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) |
| `anon_security_definer_function_executable` | `WARN` | `2` | `public.get_public_testimonies(p_limit integer, p_offset integer)` and `public.rls_auto_enable()` callable by `anon`. | **Expected / Platform Note:** `get_public_testimonies` is the intentional ADR-0002 read API masking anonymous authors and omitting email/phone PII (`SET search_path = ''`, parameterized `LIMIT`/`OFFSET`). `rls_auto_enable()` is Supabase's default event-trigger helper and was left untouched per read-only audit rules. Ref: [Lint 0028](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable) |
| `authenticated_security_definer_function_executable` | `WARN` | `4` | `public.get_public_testimonies`, `public.is_active_admin()`, `public.is_super_admin()`, and `public.rls_auto_enable()` callable by `authenticated`. | **Expected / Intentional:** `is_active_admin()` and `is_super_admin()` have `EXECUTE` revoked from `PUBLIC` and `anon` and use `SET search_path = ''` so `authenticated` RLS evaluation never recurses on `admin_profiles`. `rls_auto_enable()` is Supabase-managed. Ref: [Lint 0029](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) |
| `auth_leaked_password_protection` | `WARN` | `1` | Supabase Auth HaveIBeenPwned leaked password check disabled. | **Recommended Cutover Action (Step 5):** Enable HaveIBeenPwned password protection in Supabase Dashboard (**Auth -> Providers -> Email -> Password Security**) if enabled by plan tier, and enforce strong unique admin passphrases. Ref: [Auth Password Security](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) |

### 2.3 Performance Advisor Audit (`supabase/get_advisors`, `type: "performance"`)

| Lint Code | Severity | Count | Finding & Target | Assessment & Remediation Reference |
| :--- | :---: | :---: | :--- | :--- |
| `unused_index` | `INFO` | `1` | Index `idx_private_rate_limits_window_start` on `private.rate_limits` unused (`0` rows). | **Expected Pre-Launch:** Index accelerates sliding-window cleanup queries inside `check_rate_limit` once production traffic reaches public intake forms. Retain index. Ref: [Lint 0005](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index) |

---

## 3. Executable Post-Cutover Production Smoke-Test Log (`https://rccgmzp.com`)

Execute each check in order during the **48–72 hour cutover soak** and update `[ ] Pending Cutover` -> `[x]` with observed timestamp & tester initials.

### 3.1 Pre-DNS Cutover Gates (Run Before Switching `A` / `CNAME`)
- [ ] Pending Cutover — **Step 1 Mail Backup Verified:** All 3 legacy Qservers mailboxes (`admin@rccgmzp.com`, `info@rccgmzp.com`, `prayer@rccgmzp.com`) exported offline (`cPanel Maildir` + `.mbox`/`.eml`) and verified readable before any `MX` edit.
- [ ] Pending Cutover — **Step 2 Media & Seed Content Complete:** Remaining WordPress `wp-content/uploads` assets uploaded via `/admin` (`<= 512 KB` WebP/JPEG images, `<= 25 MB` MP3), initial sermons & events (with program `theme`s) published on `rccg-mzp`.
- [ ] Pending Cutover — **Step 3 Secrets Rotated & Vercel Configured:** `SUPABASE_SERVICE_ROLE_KEY` rotated in Supabase Dashboard, fresh 64-char hex `RATE_LIMIT_SALT` generated (`openssl rand -hex 32`), live `RESEND_API_KEY` set, and `NEXT_PUBLIC_SITE_URL=https://rccgmzp.com` saved in Vercel Production.
- [ ] Pending Cutover — **Step 4 Zoho & Resend DNS Verified:** Zoho `MX`/`TXT`/`SPF`/`DKIM`/`_dmarc` verified on root `@` and Resend `MX`/`SPF`/`DKIM` verified on `send.rccgmzp.com` (zero dual-SPF error on `@`).
- [ ] Pending Cutover — **Step 5 Supabase Auth URLs Set:** `Site URL = https://rccgmzp.com` and `Redirect URLs = https://rccgmzp.com/**`, `https://www.rccgmzp.com/**` configured on `pealdguwxukufodoupbp`.

### 3.2 Domain, TLS, Health & HTTP Security Headers (`https://rccgmzp.com`)
Run header inspection after DNS & Vercel SSL issuance:
```powershell
curl.exe -sSI https://rccgmzp.com/api/health
curl.exe -sS https://rccgmzp.com/api/health
```
- [ ] Pending Cutover — **Health Endpoint:** `GET https://rccgmzp.com/api/health` returns HTTP `200` JSON `{"status":"ok","env":"production",...}`.
- [ ] Pending Cutover — **HTTPS & Canonical Redirect:** Both `http://rccgmzp.com` and `https://www.rccgmzp.com` redirect cleanly (`307`/`308`) to `https://rccgmzp.com` with valid Vercel Let's Encrypt TLS certificate (zero mixed-content warnings).
- [ ] Pending Cutover — **Strict Security Headers Present (`curl -sSI https://rccgmzp.com`):**
  - `strict-transport-security: max-age=31536000; includeSubDomains; preload`
  - `x-content-type-options: nosniff`
  - `x-frame-options: DENY`
  - `referrer-policy: strict-origin-when-cross-origin`
  - `permissions-policy: camera=(), microphone=(), geolocation=(), focus-without-user-activation=()`
  - `cross-origin-opener-policy: same-origin-allow-popups`
  - `content-security-policy`: contains `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'` (**no `'unsafe-eval'`** in production), plus `blob:`/`data:` support and `pealdguwxukufodoupbp.supabase.co`.

### 3.3 Public Experience & Migrated Media (`360px` Mobile & `1440px` Desktop)
- [ ] Pending Cutover — **Visual Parity & Branding:** Option B crest logo, Hero Slide 1 (Obadiah 1:17 sanctuary), and Hero Slide 2 (Zion Basilica unobstructed Split Card) load crisp with `0` console/image errors on desktop & mobile.
- [ ] Pending Cutover — **Schedule, About, 11 Departments & Giving:** Exact service times, all 11 official departments, Ecobank/Jubilee-Life copy buttons + toast announcements, and footer `© 2026 RCCG Mount Zion Parish | Powered by Cek Top Ventures Ltd.` verified.
- [ ] Pending Cutover — **Migrated Supabase Media (`sermons`, `events`, `gallery`):** Uploaded flyers, gallery photos (`pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/...`), default sermon cover fallback, conditional YouTube embed, and `?download=<slug>.mp3` download link load cleanly over HTTPS.

### 3.4 Admin Authentication, Moderation, Pulpit PDF & Logout
- [ ] Pending Cutover — **Auth Protection:** Unauthenticated `https://rccgmzp.com/admin`, `/admin/testimonies`, and `/admin/inbox` redirect to `/admin/login`.
- [ ] Pending Cutover — **Admin Sign-In & CMS Flows:** Sign in with production parish admin credentials; verify `/admin/sermons`, `/admin/events`, and `/admin/gallery` uploads compress to WebP cleanly (`<= 400 KB` target / `512 KB` max).
- [ ] Pending Cutover — **Pulpit PDF & Batch Mark Read (`/admin/testimonies`):** Download `rccg-mzp-pulpit-testimonies-YYYY-MM-DD.pdf` client-side (confirm CSP permits blob download, anonymous masking renders `Anonymous Member`, and service-only items appear), then verify batch **Mark Read in Service** persists.
- [ ] Pending Cutover — **Clean Sign Out:** Click **Sign out** on `/admin/inbox`; confirm `POST /api/admin/logout` returns `303` to `/admin/login` with `Clear-Site-Data` and subsequent `/admin` access requires fresh login.

### 3.5 Public Submissions, Rate Limiting & Transactional Email (Resend)
- [ ] Pending Cutover — **Testimonies Submission & Privacy:** Submit a test testimony (`consent_publish_online=true`, `is_anonymous=true`) on `https://rccgmzp.com/testimonies`; confirm it does NOT appear until admin-approved and appears masked afterward. Verify direct REST `GET https://pealdguwxukufodoupbp.supabase.co/rest/v1/testimonies` with anon key returns HTTP `401`/`403` (`42501` permission denied). *(Delete test row after verification.)*
- [ ] Pending Cutover — **Prayer Request -> `prayer@rccgmzp.com`:** Submit a test prayer request on `https://rccgmzp.com/prayer-request`; verify row appears in `/admin/inbox` AND Resend delivers notification from `notifications@send.rccgmzp.com` into Zoho `prayer@rccgmzp.com` (check SPF/DKIM/DMARC = `PASS` in email headers). *(Delete test row after verification.)*
- [ ] Pending Cutover — **Contact Inquiry -> `info@rccgmzp.com`:** Submit a test contact inquiry on `https://rccgmzp.com/contact`; verify row appears in `/admin/inbox` AND Resend delivers notification into Zoho `info@rccgmzp.com`. *(Delete test row after verification.)*
- [ ] Pending Cutover — **Postgres Rate Limiter Verification:** Verify `private.rate_limits` increments hashed buckets cleanly on submission (confirm zero plaintext IPs stored).

### 3.6 Zoho Mail Verification (All 3 Parish Mailboxes)
- [ ] Pending Cutover — **`admin@rccgmzp.com`:** Send test email to external Gmail/Outlook AND receive external reply cleanly (authentication headers show `SPF: PASS`, `DKIM: PASS`, `DMARC: PASS`).
- [ ] Pending Cutover — **`info@rccgmzp.com`:** Send external test email AND receive reply cleanly (plus verified receipt of Contact Notification from Resend).
- [ ] Pending Cutover — **`prayer@rccgmzp.com`:** Send external test email AND receive reply cleanly (plus verified receipt of Prayer Notification from Resend).

### 3.7 48–72h Soak Sign-Off & Qservers Cancellation (Before December 17, 2026)
- [ ] Pending Cutover — **48–72 Hour Soak Clean:** Zero Vercel 5xx errors, zero email delivery bounces, and stable Supabase metrics after 48–72 hours live.
- [ ] Pending Cutover — **Final Qservers Backup Archived:** Full cPanel Home + WordPress MySQL archive downloaded and verified offline.
- [ ] Pending Cutover — **TTL Restored:** DNS TTLs raised from `300` back to `3600` seconds.
- [ ] Pending Cutover — **Formal Cancellation Receipts Archived (All 4 Non-Domain Items Cancelled Prior to Dec 17, 2026):**
  - Cancelled **Starter Pack**
  - Cancelled **Hosting Addon #1**
  - Cancelled **Hosting Addon #2**
  - Cancelled **Comodo PositiveSSL Certificate**
  - Confirmed **ONLY Domain Renewal + DNS Management** remain active for `rccgmzp.com`.

---

## 4. Cutover Sign-Off Record

| Role | Name | Sign-Off Date (WAT) | Notes / Ticket Reference |
| :--- | :--- | :--- | :--- |
| **Technical Director** | ________________________ | ____-__-__ | ________________________________________ |
| **Parish Administrator** | ________________________ | ____-__-__ | ________________________________________ |
