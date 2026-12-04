# 00 — Project Brief: RCCG Mount Zion Parish (`rccgmzp.com`)

## 1. Executive Summary
This project replaces the legacy WordPress/Qservers hosting setup of **RCCG Mount Zion Parish** with a modern, zero-fixed-cost (`₦0/mo`), high-security, mobile-first web platform hosted on **Vercel Hobby** and backed by **Supabase** (`rccg-mzp` / `pealdguwxukufodoupbp`). The new platform unifies parish information, service schedules, sermon devotionals and media, events, photo gallery, congregational testimonies (including Sunday pulpit printable sheets), confidential pastoral care requests, and role-based parish administration.

---

## 2. Client & Parish Identity

| Attribute | Official Value |
| :--- | :--- |
| **Parish Name** | RCCG Mount Zion Parish (Area 15, Zone 3, LP 44) |
| **Physical Address** | 45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria |
| **Domain** | `rccgmzp.com` (and `www.rccgmzp.com`) |
| **Official Mailboxes** | `admin@rccgmzp.com`, `info@rccgmzp.com`, `prayer@rccgmzp.com` |
| **Footer Attribution** | `© 2026 RCCG Mount Zion Parish \| Powered by Cek Top Ventures Ltd.` |
| **Scripture Anchor** | Obadiah 1:17 |

---

## 3. Stakeholders & Roles

- **Technical Director / Engineering Lead:** Reviews and approves every micro-phased gate (Gate 0 through Gate 5B).
- **Parish Leadership / Pastors (`super_admin`):** Full administrative control over content, confidential pastoral care inbox, testimony moderation, Sunday service pulpit PDF exports, and admin user management.
- **Parish Media & Editorial Team (`editor`):** Publishes sermons, events, gallery photos, and moderates congregational testimonies.
- **Congregants & Visitors (Public `anon`):** Browse schedules, sermons, events, departments, giving details, approved testimonies, and submit testimonies, prayer requests, and contact inquiries without login.

---

## 4. Target Cost & Infrastructure Architecture (`₦0/mo`)

| Layer | Provider / Tier | Purpose |
| :--- | :--- | :--- |
| **Frontend & SSR Compute** | Vercel Hobby (`₦0/mo`) | Next.js 15 App Router, TypeScript `strict: true`, Tailwind CSS |
| **Database, Auth & Storage** | Supabase Free (`rccg-mzp`, `pealdguwxukufodoupbp`, Europe) | PostgreSQL 15+, Supabase SSR Auth, 1 GB Object Storage, Postgres RPC rate limiter |
| **Parish Email Hosting** | Zoho Mail | Mailboxes for `admin@rccgmzp.com`, `info@rccgmzp.com`, `prayer@rccgmzp.com` |
| **Transactional Email** | Resend Free (`send.rccgmzp.com`) | Automated pastoral notifications for Prayer Requests and Contact Messages |
| **Rate Limiting** | PostgreSQL `private.rate_limits` + `check_rate_limit` RPC | Zero-cost sliding-window IP rate limiting using HMAC-SHA256 hashed IPs (no external Redis) |

---

## 5. Cutover Deadline & Qservers Decommission Scope

- **Hard Deadline:** Prior to **December 17, 2026** (Qservers hosting renewal/cancellation cutoff).
- **Target Cutover Window:** **December 10–14, 2026** (allowing 48–72 hours of live production verification before cancellation).
- **Mandatory Qservers Cancellation Scope (before Dec 17, 2026):**
  - **Cancel:** Qservers **Starter Pack**, **both Hosting Addons**, and **Comodo PositiveSSL Certificate**.
  - **Retain ONLY:** **Domain Renewal + DNS Management** for `rccgmzp.com`.
- **Mandatory Pre-Cancellation Migrations:**
  1. Export and archive all existing Qservers Webmail messages (`admin@rccgmzp.com`, `info@rccgmzp.com`, `prayer@rccgmzp.com`) prior to MX cutover to Zoho Mail.
  2. Extract existing WordPress media (`wp-content/uploads`: parish logo, Zion Basilica 3D render, gallery photos, event flyers), optimize for WebP/JPEG limits, upload to Supabase Storage, and seed initial sermon and event records.

---

## 6. Success Criteria

1. **Zero PII Leakage:** Confidential `prayer_requests`, `contact_messages`, `admin_profiles`, and private `testimonies` columns have zero `anon` `SELECT` access via PostgREST or UI; public testimonies are served strictly via `public.get_public_testimonies(...)` with `"Anonymous Member"` masking.
2. **Accessibility & Craft:** Full WCAG 2.2 AA compliance across `360px`–`1440px+` viewports following Modern Web Guidance patterns.
3. **Storage Quota Discipline:** Image uploads compressed client-side to WebP (`maxWidth: 1600px`, target `<= 400 KB`, bucket limit `512 KB` allowing WebP/JPEG fallback); sermon MP3 capped at `25 MB`.
4. **Thin-Vertical-Slice Quality:** Zero TypeScript/ESLint errors, verified Vitest unit & live Supabase privilege tests, and Playwright E2E coverage across mobile and desktop viewports.
