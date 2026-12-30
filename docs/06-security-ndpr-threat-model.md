# 06 — Security & NDPR Threat Model

## 1. STRIDE Threat Analysis & Controls

| Threat | Target / Vector | Control Implemented |
| :--- | :--- | :--- |
| **Spoofing** | Admin impersonation or forged session cookies | Supabase SSR Auth (`HttpOnly`, `SameSite=Lax`, `Secure` in prod) + `src/middleware.ts` verifying active `admin_profiles` record (`is_active = true`). |
| **Tampering** | Malicious form payloads, oversized uploads, HTML injection | Strict Zod validation on all Server Actions; parameterized Supabase queries (no raw SQL strings); Storage MIME & size limits (`512 KB` WebP/JPEG, `25 MB` MP3); React escaping + CSP blocking inline scripts. |
| **Repudiation** | Unaudited status changes or missing pastoral notifications | `created_at` / `updated_at` / `read_in_service_at` timestamps; `created_by` foreign key to `admin_profiles`; structured Resend delivery logs (without PII bodies). |
| **Information Disclosure** | PostgREST querying `testimonies`, `prayer_requests`, `contact_messages`, `first_timers`, or `admin_profiles` as `anon` | Explicit `REVOKE ALL` + zero `anon` `SELECT` on those 5 base tables, plus zero `anon` `INSERT` on `first_timers` (`0010`); `REVOKE ALL ON SCHEMA private`; public testimonies exposed ONLY via `get_public_testimonies()` RPC masking `is_anonymous = true` as `'Anonymous Member'` and omitting email/phone; role-scoped RLS (`TO anon` vs `TO authenticated`); `submitFirstTimerAction` enforces honeypot, Zod, and `check_rate_limit` (`12` per `900s`) before writing via `service_role` with `entry_source = 'web_qr'`, `follow_up_status = 'new'`, `visit_date = Lagos today`, and admin fields `NULL`. |
| **Denial of Service** | Public form spam flooding database & Resend quota | Hidden honeypot (`website_hp`, `tabindex="-1"`, `aria-hidden="true"`) + zero-cost PostgreSQL sliding-window rate limiter (`check_rate_limit` RPC via `private.rate_limits` with HMAC-SHA256 IP hashes). |
| **Elevation of Privilege** | Non-admin authenticated user or `anon` calling admin RPCs/tables | `is_active_admin()` and `is_super_admin()` `EXECUTE` revoked from `PUBLIC` and `anon`; `admin_profiles` CRUD restricted to `is_super_admin()`; `check_rate_limit` restricted to `service_role`. |

---

## 2. Nigeria Data Protection Act (NDPA) / NDPR Privacy Controls

1. **Data Minimization:** Contact email/phone are optional on Prayer Requests and Testimonies, and only `visit_type`, `full_name`, and `phone` are required on `/welcome`; IP addresses are never stored in plaintext—only irreversible HMAC-SHA256 digests (`RATE_LIMIT_SALT`) in `private.rate_limits` with automatic stale-window purging.
2. **Explicit Consent Separation:** Testimonies collect three independent consent checkboxes:
   - `consent_read_in_service` (church pulpit reading only — may remain `consent_publish_online = false`).
   - `consent_publish_online` (public web display via `get_public_testimonies` only).
   - `audio_public_consent` (default `false`; explicit opt-in required before an approved voice recording may play publicly via short-lived signed URL — leaving it unchecked keeps the actual audio strictly pastoral/pulpit only).
   - Audio recordings live in private bucket `testimony-audio` (`public = false`, zero `anon` Storage policies, `3 MB` cap, single-prefix immutable UUID paths `audio/<uuid>.<ext>` verified server-side via `.info()` and partial unique index). Email notifications never include signed audio URLs.
3. **Confidentiality & Anonymity:**
   - Prayer requests default `is_confidential = true` and are readable only by active parish admins (`prayer_requests` zero `anon` `SELECT`).
   - Anonymous testimonies (`is_anonymous = true`) always render as `"Anonymous Member"` in both `get_public_testimonies` and the A4 Pulpit PDF sheet.
4. **Log Hygiene:** Server logs and Resend error logs never print prayer request bodies, testimony bodies, or personal contact details.

---

## 3. HTTP Security Headers (`next.config.ts` & `/api/admin/logout`)

| Header | Value & Purpose |
| :--- | :--- |
| **`Strict-Transport-Security`** | `max-age=31536000; includeSubDomains; preload` (enable preload after initial 300s production verification in Phase 5B) |
| **`X-Content-Type-Options`** | `nosniff` |
| **`X-Frame-Options`** | `DENY` |
| **`Referrer-Policy`** | `strict-origin-when-cross-origin` |
| **`Permissions-Policy`** | `camera=(), microphone=(self), geolocation=(), focus-without-user-activation=()` (`microphone=(self)` enables same-origin voice testimony recording across Next.js SPA navigations while still blocking cross-origin iframes) |
| **`Cross-Origin-Opener-Policy`** | `same-origin-allow-popups` |
| **`Content-Security-Policy`** | `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://pealdguwxukufodoupbp.supabase.co https://i.ytimg.com; media-src 'self' blob: https://pealdguwxukufodoupbp.supabase.co; connect-src 'self' blob: data: https://pealdguwxukufodoupbp.supabase.co wss://pealdguwxukufodoupbp.supabase.co; font-src 'self' data: https://fonts.gstatic.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://www.google.com https://maps.google.com; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self';` |
| **`Clear-Site-Data`** | `"cookies", "storage", "cache"` returned on `POST /api/admin/logout` |

> [!NOTE]
> `blob:` and `data:` are explicitly included in `img-src`, `media-src`, `connect-src`, and `worker-src` as required by client-side WebP compression previews and `@react-pdf/renderer` `pdf(...).toBlob()` browser downloads, while `object-src 'none'`, `base-uri 'none'`, and `frame-ancestors 'none'` remain strictly enforced.
