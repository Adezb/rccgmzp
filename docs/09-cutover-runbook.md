# 09 — Production Cutover Runbook (`rccgmzp.com`)

> [!IMPORTANT]
> **Hard Cancellation Deadline:** All backup, migration, DNS cutover, and 48–72 hour production soak checks MUST complete **prior to December 17, 2026** so Qservers non-domain services can be formally cancelled before renewal.
> **Target Cutover & Soak Window:** **December 10–14, 2026** (lower Qservers DNS TTLs to `300` seconds at least 48 hours beforehand).

---

## 1. Cutover Architecture & Scope Summary

| Component | Target Production Configuration |
| :--- | :--- |
| **Git Repository** | `https://github.com/Adezb/rccgmzp` (`main` branch) |
| **Application Hosting** | Vercel Hobby (`₦0/mo`) — Next.js 15 App Router (`rccgmzp.com`, `www.rccgmzp.com`) |
| **Database, Auth & Storage** | Supabase Free (`rccg-mzp`, `project_id: pealdguwxukufodoupbp`, Europe) |
| **Parish Mailboxes** | Zoho Mail on root domain (`admin@rccgmzp.com`, `info@rccgmzp.com`, `prayer@rccgmzp.com`) |
| **Transactional Email** | Resend Free on dedicated subdomain (`send.rccgmzp.com`, sender `notifications@send.rccgmzp.com`) |
| **Domain & DNS Registrar** | Qservers (**Retain ONLY Domain Renewal + DNS Management**) |

### Pre-Flight Sequence Overview

```mermaid
flowchart LR
    S1["Step 1: Backup Qservers Webmail (All 3 Mailboxes)"] --> S2["Step 2: Migrate WP Media & Content to rccg-mzp"]
    S2 --> S3["Step 3: Deploy Vercel Hobby + Rotate Keys & Env Vars"]
    S3 --> S4["Step 4: Apply Zoho & Resend Email DNS (Zero Conflict)"]
    S4 --> S5["Step 5: Update Supabase Auth Production URLs"]
    S5 --> S6["Step 6: Point Root A / www CNAME, 48-72h Soak & Cancel Qservers Addons"]
```

---

## Step 1 — Backup Existing Qservers Webmail BEFORE Modifying MX Records

> [!CAUTION]
> **Do NOT add or modify any `MX` records on Qservers until all three parish mailboxes have been completely backed up and verified offline.** Changing `MX` before exporting risks losing access to server-stored messages or misrouting in-flight replies.

### 1.1 Mailboxes Requiring Full Export
1. `admin@rccgmzp.com`
2. `info@rccgmzp.com`
3. `prayer@rccgmzp.com`

### 1.2 Backup Execution Procedure
For **each** mailbox (`admin@`, `info@`, `prayer@rccgmzp.com`):

1. **cPanel Raw Maildir Snapshot (Recommended Primary Archive):**
   - Sign into **Qservers cPanel -> File Manager** (or SFTP) and compress `~/mail/rccgmzp.com/<mailbox>/` (and keep a full `cPanel -> Backup -> Download a Home Directory Backup` archive offline).
2. **Roundcube / IMAP Client Export (Readable MBOX / EML Archive):**
   - Connect via Qservers Webmail (Roundcube) or Thunderbird IMAP (`mail.rccgmzp.com` or Qservers server hostname while cPanel mail is still active).
   - Export **Inbox**, **Sent**, **Drafts**, **Archive**, and any custom folders to `.mbox` or `.eml` bundles (and optionally import into Zoho Mail via Zoho's Migration / POP/IMAP tool once Zoho mailboxes are active).
3. **Verify Archive Integrity Offline:**
   - Open at least 2 exported `.eml`/`.mbox` messages per mailbox locally to confirm non-zero size and readable attachments/headers.
   - Store the encrypted/password-protected backup archive in two offline locations (Technical Director workstation + parish cloud drive).

---

## Step 2 — Migrate Remaining WordPress Media & Initial Content to Supabase

### 2.1 Assets Already Bundled Locally in Repository
The following core parish visual assets are already verified in `public/images/` in `github.com/Adezb/rccgmzp`:
- `public/images/rccg-site-icon.png` (Option B crisp header/footer crest & site favicon)
- `public/images/hero-sanctuary.jpeg` (Hero Slide 1 sanctuary interior)
- `public/images/hero-basilica.jpg` (Hero Slide 2 Zion Basilica render)
- `public/images/default-sermon-cover.webp` (ADR-0004 fallback sermon artwork)

### 2.2 Remaining WordPress Media Extraction (`wp-content/uploads`)
1. From Qservers **cPanel -> File Manager** (or FTP/cPanel Home Backup), download `public_html/wp-content/uploads/`.
2. Filter out duplicate WordPress-generated thumbnail sizes (`*-150x150.*`, `*-300x200.*`, `*-1024x.*`, etc.) so only original full-resolution photos, event flyers, sermon covers, and audio MP3 files remain.
3. Upload assets directly through the authenticated `/admin` CMS (**NOT** raw SQL inserts for media URLs unless uploading cleanly into `rccg-mzp` buckets), enforcing ADR-0003 storage caps:
   - **Image buckets** (`sermon-covers`, `event-flyers`, `gallery-media`): Admin UI automatically compresses images client-side to **WebP** (`maxWidth: 1600px`, target `<= 400 KB`) with JPEG fallback, capped at **`512 KB` (`524288` bytes)**.
   - **Audio bucket** (`sermon-audio`): MP3 uploads (`audio/mpeg`) capped at **`25 MB` (`26214400` bytes)** and rendered with `?download=<slug>.mp3`.

### 2.3 Seed Initial Production Records on `rccg-mzp` (`pealdguwxukufodoupbp`)
1. **Sermons (`/admin/sermons`):** Confirm published parish devotionals/sermons exist in `public.sermons` (text-only devotionals require only `title`, `preacher`, `scripture_reference`, `sermon_date`, and `devotional_text`; `youtube_url`, `cover_image_url`, and `audio_mp3_url` are optional per ADR-0004).
2. **Events (`/admin/events`):** Publish upcoming parish programs (including optional program **`theme`** such as monthly/annual conference themes and `Africa/Lagos` WAT start/end timestamps) plus key milestone past events if appropriate.
3. **Gallery (`/admin/gallery`):** Upload curated high-resolution parish sanctuary, worship, and fellowship photographs converted to `<= 400 KB` WebP with clean titles, captions, and `display_order`.
4. **Pastoral Admin Accounts (`public.admin_profiles`):** Confirm active `super_admin` and `editor` accounts exist in Supabase Auth + `public.admin_profiles` (`is_active = true`) using strong unique credentials, and verify `/admin/login` access works before public launch.

---

## Step 3 — Vercel Hobby Deployment & Production Environment Variables

### 3.1 Lower Qservers DNS TTL First (T-48 Hours Before Cutover)
In **Qservers -> DNS Zone Editor** for `rccgmzp.com`, set the TTL on root `A` (`@`), `www`, `MX`, and email `TXT` records to **`300` seconds** (5 minutes) at least 48 hours before cutover. This ensures rapid global propagation and sub-5-minute rollback if needed.

### 3.2 Import Repository into Vercel Hobby
1. Sign in to **Vercel** (Hobby plan, `₦0/mo`) and click **Add New... -> Project**.
2. Import **`https://github.com/Adezb/rccgmzp`** (`main` branch).
3. Keep Next.js build settings at defaults:
   - **Framework Preset:** `Next.js`
   - **Build Command:** `npm run build`
   - **Output Directory:** `.next`
   - **Node.js Version:** `20.x` or `22.x` LTS

### 3.3 Production Environment Variables Checklist (Vercel -> Project Settings -> Environment Variables)

> [!CAUTION]
> **Mandatory Pre-Launch Key Rotation & Secret Hygiene:**
> - **ROTATE `SUPABASE_SERVICE_ROLE_KEY`** in the Supabase Dashboard (`rccg-mzp` -> **Project Settings -> API**) **before** pasting the new key into Vercel Production Environment Variables (also update your local gitignored `.env.local` if continued local admin testing is needed). Never reuse pre-launch development service-role keys in production.
> - **GENERATE a fresh 32-byte hex `RATE_LIMIT_SALT`** (`openssl rand -hex 32`) specifically for production so hashed IPs in `private.rate_limits` cannot be precomputed.

Configure **all** variables below under Vercel **Production** scope:

| Variable Name | Required | Production Value / Generation Instruction | Notes |
| :--- | :---: | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | `https://pealdguwxukufodoupbp.supabase.co` | Target Supabase project (`rccg-mzp`, Europe). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Anon / Publishable public key from `rccg-mzp` Dashboard | Safe for client bundle; enforced via PostgreSQL `REVOKE`/`GRANT` + role-scoped RLS. |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (Secret) | **Rotate first** in Supabase Dashboard (`Project Settings -> API`), then paste newly generated key | Used server-side only for `private.rate_limits` RPC (`check_rate_limit`). Keep **Sensitive** toggle ON in Vercel. |
| `RATE_LIMIT_SALT` | Yes (Secret) | Fresh 64-char hex string from `openssl rand -hex 32` | Used for HMAC-SHA256 IP digests in `src/lib/security/rate-limit.ts`. Keep **Sensitive** toggle ON. |
| `RESEND_API_KEY` | Yes (Secret) | Live Resend API key (`re_...`) scoped to verified `send.rccgmzp.com` domain | Required so Prayer Request & Contact notifications send in prod (`re_your_*` placeholders are skipped cleanly). |
| `RESEND_FROM_EMAIL` | Optional | Omit to default to `RCCG Mount Zion Parish <notifications@send.rccgmzp.com>` | Verified sender identity on `send.rccgmzp.com`. |
| `PRAYER_INBOX_EMAIL` | Yes | `prayer@rccgmzp.com` | Recipient for `/prayer-request` submissions. |
| `INFO_INBOX_EMAIL` | Yes | `info@rccgmzp.com` | Recipient for `/contact` inquiries. |
| `NEXT_PUBLIC_SITE_URL` | Yes | `https://rccgmzp.com` | Canonical production origin. |
| `NEXT_PUBLIC_ONESIGNAL_APP_ID` | Optional (Push) | UUID from OneSignal Dashboard (`Settings -> Keys & IDs`) | Public Web Push App ID for `OneSignalProvider` (gracefully disabled if unset). |
| `ONESIGNAL_REST_API_KEY` | Optional (Secret) | Server REST API Key from OneSignal Dashboard | Used server-only in `src/lib/push/onesignal.ts` (`Authorization: Key ...`). Keep **Sensitive** toggle ON. |

**Generate fresh `RATE_LIMIT_SALT` commands:**
- **macOS / Linux / Git Bash:**
  ```bash
  openssl rand -hex 32
  ```
- **Windows PowerShell (Node fallback if OpenSSL is unavailable):**
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

### 3.4 Trigger Initial Production Build & Preview Domain Check
1. Click **Deploy** in Vercel.
2. Once deployed to `*.vercel.app`, test `GET https://<vercel-preview-domain>/api/health` and confirm HTTP `200` with JSON `{ "status": "ok", ... }`.
3. In Vercel **Project -> Settings -> Domains**, bind **both**:
   - `rccgmzp.com` (primary canonical domain)
   - `www.rccgmzp.com` (redirect `307`/`308` permanent redirect to `https://rccgmzp.com`)
4. Copy the exact DNS targets displayed by Vercel (typically `A` `@` -> `76.76.21.21` and `CNAME` `www` -> `cname.vercel-dns.com`).

---

## Step 4 — Zero-Conflict DNS Configuration (Zoho Mail Root vs. Resend Subdomain)

> [!IMPORTANT]
> **DNS Separation Rule:** Root domain `@` (`rccgmzp.com`) handles **Zoho Mail inbound/outbound** mail (`MX` + **one single** root `SPF` `TXT` + Zoho `DKIM` + `DMARC`). **Resend transactional notifications** live exclusively on the isolated subdomain **`send.rccgmzp.com`** (`MX`, `SPF`, `DKIM`), preventing `SPF` multiple-record errors or `MX` collisions.
> Always copy the exact DKIM selector, verification token, and regional Zoho MX hostnames (e.g., `mx.zoho.com` vs `mx.zoho.eu` depending on tenant region) directly from your **Zoho Admin Console** and **Resend Domains** dashboard before saving.

### 4.1 Complete Qservers DNS Zone Table (`rccgmzp.com`)

| Purpose | Type | Name / Host | Value / Target | Priority | TTL | Conflict Check |
| :--- | :---: | :--- | :--- | :---: | :---: | :--- |
| **Vercel Apex Web** | `A` | `@` | `76.76.21.21` *(or exact IP shown in Vercel Domains)* | — | `300` (soak) -> `3600` | Replaces old Qservers cPanel server IP at cutover. |
| **Vercel WWW Web** | `CNAME` | `www` | `cname.vercel-dns.com` | — | `300` (soak) -> `3600` | Delete any legacy `A` record for `www` before adding `CNAME`. |
| **Zoho Domain Verification** | `TXT` | `@` | `zoho-verification=zb<exact-token-from-zoho>` | — | `300` | Coexists safely with root SPF `TXT`. |
| **Zoho Inbound Mail #1** | `MX` | `@` | `mx.zoho.com` *(or regional Zoho host from console)* | `10` | `300` | Remove old Qservers/cPanel `MX` only **after Step 1 backup**. |
| **Zoho Inbound Mail #2** | `MX` | `@` | `mx2.zoho.com` | `20` | `300` | Secondary Zoho MX. |
| **Zoho Inbound Mail #3** | `MX` | `@` | `mx3.zoho.com` | `50` | `300` | Tertiary Zoho MX. |
| **Zoho Root SPF (ONLY ONE root SPF!)** | `TXT` | `@` | `v=spf1 include:zoho.com ~all` *(or `include:zoho.eu` per console)* | — | `300` | **Never create two `v=spf1` TXT records on `@`.** Edit existing `@` SPF instead. |
| **Zoho Root DKIM** | `TXT` | `<zselector>._domainkey` *(e.g. `zmail._domainkey`)* | `v=DKIM1; k=rsa; p=<zoho-public-key>` | — | `300` | Selector name comes directly from Zoho Mail Admin -> Domain -> DKIM. |
| **Root DMARC Policy** | `TXT` | `_dmarc` | `v=DMARC1; p=quarantine; rua=mailto:admin@rccgmzp.com; sp=none; adkim=r; aspf=r; pct=100` | — | `300` | Start with `p=none` for 48h soak if desired, then raise to `p=quarantine`. |
| **Resend Bounce / Return-Path MX** | `MX` | `send` | `feedback-smtp.<region>.amazonses.com` *(exact value from Resend Domains)* | `10` | `300` | Scoped strictly to `send.rccgmzp.com` — **does not touch root `@` MX**. |
| **Resend Subdomain SPF** | `TXT` | `send` | `v=spf1 include:amazonses.com ~all` *(exact value from Resend Domains)* | — | `300` | Scoped strictly to `send.rccgmzp.com` — **zero collision with root Zoho SPF**. |
| **Resend Subdomain DKIM** | `TXT` | `resend._domainkey.send` *(exact selector from Resend)* | `p=<resend-dkim-public-key>` *(exact value from Resend)* | — | `300` | Verify **Status = Verified** in Resend Dashboard before Step 6 soak tests. |

### 4.2 Verify Email DNS Before Cutting Over Web `A`/`CNAME`
Because Zoho Mail (`MX` on `@`) and Resend (`send.rccgmzp.com`) can be verified **before** moving root web traffic (`A` `@` / `CNAME` `www`), verify email DNS first (only after Step 1 Qservers webmail backup is complete!):

```powershell
# PowerShell DNS verification check (Windows)
Resolve-DnsName -Name rccgmzp.com -Type MX
Resolve-DnsName -Name rccgmzp.com -Type TXT
Resolve-DnsName -Name _dmarc.rccgmzp.com -Type TXT
Resolve-DnsName -Name send.rccgmzp.com -Type MX
Resolve-DnsName -Name send.rccgmzp.com -Type TXT
Resolve-DnsName -Name resend._domainkey.send.rccgmzp.com -Type TXT
```

1. Confirm all 3 Zoho Mailboxes (`admin@rccgmzp.com`, `info@rccgmzp.com`, `prayer@rccgmzp.com`) are provisioned and **Verified** in Zoho Admin Console.
2. Confirm `send.rccgmzp.com` shows **Verified** in Resend Dashboard (`MX`, `SPF`, `DKIM`).

---

## Step 5 — Update Supabase Auth Production URLs (`pealdguwxukufodoupbp`)

Open **Supabase Dashboard -> Project `rccg-mzp` (`pealdguwxukufodoupbp`) -> Authentication -> URL Configuration**:

1. Set **Site URL** to:
   - `https://rccgmzp.com`
2. Configure **Redirect URLs**:
   - `https://rccgmzp.com/**`
   - `https://www.rccgmzp.com/**`
3. Remove any temporary `http://localhost:*` redirect wildcard from production Auth allowlists once local testing ends (or retain `http://localhost:3000/**` strictly during active development).
4. **Password Security Check (`auth_leaked_password_protection` advisory):**
   - Navigate to **Authentication -> Sign In / Providers -> Email -> Password Security** in Supabase Dashboard and enable **Prevent use of leaked passwords (HaveIBeenPwned)** if available on the active Supabase plan, and confirm all active `admin_profiles` accounts use unique `16+` character passphrases.

---

## Step 6 — Qservers Web DNS Cutover, 48–72h Soak & Formal Service Cancellation

### 6.1 Record Legacy Rollback Target First
Before changing `@` `A` or `www` `CNAME` in Qservers Zone Editor:
```powershell
Resolve-DnsName -Name rccgmzp.com -Type A | Format-Table Name, IPAddress, TTL
```
Record the existing Qservers shared hosting IP address offline. With `TTL = 300`, restoring this `A` record reverts live traffic to legacy WordPress within 5 minutes if an emergency rollback is ever needed.

### 6.2 Switch Web DNS to Vercel Hobby (`rccgmzp.com`)
1. In Qservers **DNS Zone Editor**, update:
   - `A` `@` -> `76.76.21.21` (TTL `300`)
   - `CNAME` `www` -> `cname.vercel-dns.com` (TTL `300`; delete any conflicting `www` `A` record first)
2. Watch **Vercel -> Project Settings -> Domains** until both `rccgmzp.com` and `www.rccgmzp.com` report **Valid Configuration** and automatic Let's Encrypt **TLS/SSL Issued**.
3. Wait for propagation and verify resolution:
   ```powershell
   Resolve-DnsName -Name rccgmzp.com -Type A
   Resolve-DnsName -Name www.rccgmzp.com -Type CNAME
   ```

### 6.3 Execute 48–72 Hour Production Soak Verification
Immediately after SSL issuance—and again at T+24h and T+48h—run **every** live check in [10-launch-verification.md](file:///c:/Users/HP/Desktop/CLIENT%20PROJECTS/rccgmzp/docs/10-launch-verification.md) Section 3 until every item is signed off (`[x]`).

### 6.4 Emergency Rollback Procedure (If Critical Issue Detected During Soak)
1. Re-point Qservers root `A` `@` back to the recorded Qservers IP (`TTL = 300`).
2. Leave Qservers WordPress files and databases intact until soak sign-off passes cleanly (which is why hosting services are **never** cancelled before the 48–72h soak completes).

### 6.5 Final Pre-Cancellation cPanel Archive & Formal Qservers Cancellation (Prior to December 17, 2026)

> [!CAUTION]
> Complete this section **only after** all Section 3 checks in `docs/10-launch-verification.md` pass cleanly across the 48–72 hour soak window, and **strictly before December 17, 2026**.

1. **Final Offline Archive:**
   - Access legacy Qservers cPanel directly by server IP/hostname (`https://<qservers-server-host>:2083`) and download a final **Full cPanel Backup** (`public_html` WordPress files, WordPress MySQL `.sql` dump, and final mail check confirming zero missed messages landed in cPanel post-MX switch).
2. **Raise Live DNS TTLs:**
   - Once production stability is confirmed, raise Qservers `@` `A`, `www` `CNAME`, `MX`, and email `TXT` TTLs from `300` back to `3600` (1 hour).
3. **Cancel All Four Non-Domain Qservers Services (Billing / Client Area):**
   Log into the **Qservers Client Area -> Services / Support** and submit formal cancellation requests (**Immediate / End-of-Billing Cancellation** prior to December 17, 2026) for **ALL FOUR** non-domain line items:
   - [ ] **Item 1:** **Starter Pack** hosting plan -> **CANCELLED**
   - [ ] **Item 2:** **Hosting Addon #1** -> **CANCELLED**
   - [ ] **Item 3:** **Hosting Addon #2** -> **CANCELLED** *(confirm both Hosting Addons are cancelled)*
   - [ ] **Item 4:** **Comodo PositiveSSL Certificate** -> **CANCELLED** *(Vercel provides free auto-renewing SSL)*
4. **Confirm Retained Domain Services ONLY:**
   - [ ] **Retain ONLY:** **Domain Renewal** (`rccgmzp.com`) + **DNS Management** with auto-renew active so `rccgmzp.com` DNS and ownership never lapse.
   - [ ] Archive Qservers cancellation ticket/confirmation emails with the handover documentation.
