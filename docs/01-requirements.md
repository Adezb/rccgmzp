# 01 — Product Requirements Document (PRD): RCCG Mount Zion Parish

## 1. Public Website Functional Requirements

### 1.1 Global Navigation & Footer
- **Header (`SiteHeader`):** Sticky responsive navigation bar featuring a `"Skip to main content"` link, parish logo/wordmark, single `<nav aria-label="Primary">` tree with `aria-current="page"`, links to Home (`/`), About (`/about`), Departments (`/departments`), Sermons (`/sermons`), Events (`/events`), Testimonies (`/testimonies`), Give (`/give`), Prayer Request (`/prayer-request`), and Contact (`/contact`), plus an accessible mobile `<dialog>` swipe-to-dismiss navigation drawer.
- **Footer (`SiteFooter`):** Parish address (`45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria`), official emails (`info@rccgmzp.com`, `prayer@rccgmzp.com`), quick navigation links, service times summary, and exact copyright attribution:
  `© 2026 RCCG Mount Zion Parish | Powered by Cek Top Ventures Ltd.`

### 1.2 Home Page (`/`)
1. **2-Slide Hero Carousel (`HeroCarousel`):**
   - **Slide 1 (LCP Priority):** Parish Welcome + **Obadiah 1:17** scripture anchor + primary CTAs (Plan Your Visit / Latest Sermons).
   - **Slide 2:** **Zion Basilica Project** spotlight + CTA to `/give`.
2. **Quick-Action Cards (`QuickActionGrid`):** 4 prominent action cards linking to:
   - **Prayer Request** (`/prayer-request`)
   - **Share Testimony** (`/testimonies`)
   - **Latest Sermons** (`/sermons`)
   - **Upcoming Events** (`/events`)
3. **Service Schedule (`ServiceScheduleSection`):** Structured cleanly to highlight both regular in-person worship and monthly online RCCG Headquarters transmissions:
   - **Regular Sundays (2nd – 5th Sundays):**
     - First Service: `7:30 AM – 9:00 AM`
     - Sunday School: `9:00 AM – 9:45 AM`
     - Second Service: `9:45 AM – 11:30 AM`
   - **First Sundays (Monthly Thanksgiving Service):**
     - Live online transmission with RCCG Headquarters via **Dove TV** or **YouTube Live**
   - **Midweek Services:**
     - **Tuesdays:** Wisdom Class (`6:30 PM`)
     - **Thursdays (2nd – 5th Thursdays):** Praise, Power & Pentecost (PPP) (`6:30 PM`)
     - **First Thursday of Every Month:** Holy Communion Service with Daddy G.O, Pastor E.A. Adeboye (`6:30 PM`) — Live online transmission via **YouTube Live**
4. **Latest Sermon Preview (`LatestSermonPreview`):** Displays the most recent published sermon (with `/images/default-sermon-cover.webp` fallback if `cover_image_url` is `null`) or a graceful empty-state card.
5. **Location Map (`LocationMapSection`):** Embedded Google Map for `45 Yetunde Brown Street, Ifako, Gbagada, Lagos` with `loading="lazy"` and descriptive `title` attribute.

### 1.3 About (`/about`)
- Parish history and spiritual heritage.
- RCCG Vision & Mission statements.
- **H.I.G.H.E.R.** Core Values presentation.
- **Lightbox Photo Gallery:** Grid of published `gallery_items` opening in a native modal `<dialog>` lightbox with keyboard navigation (`Prev`/`Next`/`Esc`) and descriptive `alt` captions.

### 1.4 Departments (`/departments`)
- Responsive directory showcasing all **11 locked-in parish departments**:
  1. **Choir**
  2. **Youth Ministry**
  3. **Children's Church**
  4. **Prayer Warriors**
  5. **Women Fellowship**
  6. **Men Fellowship**
  7. **Evangelism**
  8. **Technical/Media Team**
  9. **Ushering**
  10. **Workers In Training**
  11. **Welfare Department**
- Includes a clear **3-Step Joining Guide** directing prospective workers to `/contact`.

### 1.5 Online Giving (`/give`)
- Displays both official church accounts under **`RCCG MOUNT ZION PARISH`**:
  1. **Offering, Tithe & Thanksgiving:** **Ecobank** — Account Number: `4432026642`
  2. **Support Zion Basilica Project:** **Jubilee-Life Mortgage Bank Plc** — Account Number: `0001279272`
- Each account card provides a **1-click Copy Account Number** button with icon-swap state, accessible `role="status"` confirmation, and non-intrusive toast feedback.

### 1.6 Multi-Format Sermons (`/sermons`, `/sermons/[slug]`)
- **Archive (`/sermons`):** Searchable by title/preacher/scripture (`<search>`), paginated, displaying media availability badges (Video / Audio / Devotional).
- **Detail (`/sermons/[slug]`):**
  - Strictly honors **ADR-0004 Optional Media Rule**: required fields are `title`, `preacher`, `scripture_reference`, `sermon_date`, and `devotional_text`.
  - `youtube_url`, `cover_image_url`, and `audio_mp3_url` are **strictly optional** so admins can publish text-only devotionals.
  - Renders `/images/default-sermon-cover.webp` whenever `cover_image_url` is `null`.
  - Conditionally renders YouTube `<iframe>` (`youtube-nocookie.com`) only when `youtube_url` is present.
  - Conditionally renders `<audio controls preload="none">` AND an explicit **Download MP3** button appending `?download=<slug>.mp3` to the Supabase Storage URL whenever `audio_mp3_url` is present.

### 1.7 Events (`/events`)
- Public events listing with **Upcoming / Past** filter tabs, keyword `<search>`, event flyers, date/time formatted in `Africa/Lagos` (`WAT`), location, and optional church program **`theme`** display.

### 1.8 Congregational Testimonies (`/testimonies`)
- **Approved Public Feed:** Fetches exclusively via `public.get_public_testimonies(p_limit, p_offset)` (never querying base `public.testimonies` directly as `anon`), returning only rows with `status = 'approved' AND consent_publish_online = true`, and masking `author_name` as **`"Anonymous Member"`** when `is_anonymous = true`.
- **No-Login Submission Form:**
  - Fields: `author_name`, optional `author_email`, optional `author_phone`, `category` (Healing, Provision, Deliverance, Career & Academics, Family & Marriage, Salvation, Thanksgiving), `title`, `body`, `is_anonymous` toggle, and **two separate consent checkboxes**:
    1. `consent_read_in_service` — Permission to read testimony during church service.
    2. `consent_publish_online` — Permission to publish testimony on `rccgmzp.com`.
  - Protected by Zod validation, `website_hp` honeypot, and Postgres RPC IP rate limiting.
  - Uses plain `.insert(payload)` without `.select()` chaining because `anon` holds `INSERT`-only privilege.

### 1.9 Pastoral Care (`/prayer-request` & `/contact`)
- **Prayer Request (`/prayer-request`):** Optional requester name/email/phone, `is_anonymous` toggle, `request_body`, NDPR confidentiality notice, Zod validation, `website_hp` honeypot, Postgres RPC rate limiting, plain `.insert(payload)` into `prayer_requests`, and Resend email notification to `prayer@rccgmzp.com`.
- **Contact (`/contact`):** Sender name, email, optional phone, subject, message body, parish contact details (`admin@rccgmzp.com`, `info@rccgmzp.com`, `prayer@rccgmzp.com`, 45 Yetunde Brown Street, service times summary), Zod + honeypot + rate limit, plain `.insert(payload)` into `contact_messages`, and Resend email notification to `info@rccgmzp.com`.

---

## 2. Admin CMS & Governance Requirements (`/admin/*`)

- **Authentication & RBAC (`/admin/login`):** Supabase SSR Auth guarded by `src/middleware.ts` verifying an active row in `public.admin_profiles` (`role IN ('super_admin', 'editor')` and `is_active = true`). Logout endpoint (`/api/admin/logout`) emits `Clear-Site-Data: "cookies", "storage", "cache"`.
- **Sermons CMS (`/admin/sermons`):** Create, edit, publish/unpublish, delete sermons; publish text-only devotionals with zero media; optional cover image compression (target `<= 400 KB` WebP, bucket max `512 KB` WebP/JPEG) and optional MP3 upload (`<= 25 MB`).
- **Events CMS (`/admin/events`):** Create, edit, publish/unpublish, delete events including optional `theme`, `is_featured`, and optional flyer upload (`<= 512 KB` WebP/JPEG).
- **Gallery CMS (`/admin/gallery`):** Upload/compress photos (target `<= 400 KB` WebP, bucket max `512 KB` WebP/JPEG), edit title/caption/category/display order, toggle published, delete with Storage cleanup.
- **Testimonies Moderation & Pulpit PDF (`/admin/testimonies`):**
  - Filter by status (`pending`, `approved`, `archived`), unread-for-service queue, and consent flags.
  - Approve or archive testimonies; checkbox-select rows.
  - **Client-Side A4 Pulpit PDF Export:** Uses `@react-pdf/renderer` (`pdf(...).toBlob()`) inside `/admin/testimonies` to generate a clean, large-print (13–14pt) A4 Sunday service pulpit sheet supporting:
    - Mode A: Export **all unread approved service-consented testimonies** (`status = 'approved' AND consent_read_in_service = true AND is_read_in_service = false`, including items where `consent_publish_online = false`).
    - Mode B: Export **manually checkbox-selected testimonies** (including items where `consent_read_in_service = true AND consent_publish_online = false`).
  - **Batch "Mark Read in Service":** Marks selected testimonies `is_read_in_service = true` and records `read_in_service_at`.
- **Confidential Inbox (`/admin/inbox`):** Tabbed view for **Prayer Requests** (`new` → `prayed_for` → `archived`) and **Contact Messages** (`new` → `replied` → `archived`).

---

## 3. Non-Functional Requirements

- **Type Safety & Tooling:** TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, ESLint, Vitest unit + live Supabase privilege tests, Playwright E2E (`360px` & `1440px`).
- **Accessibility:** WCAG 2.2 AA (`>= 4.5:1` text contrast, `>= 3:1` UI/focus contrast, semantic landmarks, single `<h1>` per page, keyboard-navigable controls, `prefers-reduced-motion` and `forced-colors` support).
- **Security Headers:** Strict CSP (allowing `blob:`/`data:` for client WebP previews & PDF downloads, plus YouTube/Google Maps/Supabase), HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy`.
