# 05 — Route Map, API Endpoints & Server Actions Specification

## 1. Next.js 15 App Router Route Map

### Public Routes
| Route | Rendering | Data Source / Actions |
| :--- | :--- | :--- |
| `/` | Server Component | Latest published sermon (`sermons` segment priority + fallback), hero carousel, service schedule, map |
| `/about` | Server Component | Parish profile, Vision/Mission, H.I.G.H.E.R. values, published `gallery_items` + modal `<dialog>` Lightbox |
| `/departments` | Static/RSC | All 11 locked-in departments + 3-Step Joining Guide |
| `/give` | Static/RSC | Official Ecobank & Jubilee-Life Mortgage Bank Plc accounts + 1-click `CopyButton` |
| `/sermons` | Dynamic RSC | Word & Devotionals Hub: active `word_segments` filter tabs (`?segment=`), Daily Devotional spotlight, search (`<search>` GET params), pagination, offline recent readings |
| `/sermons/[slug]` | Dynamic RSC | Single entry view with safe Server AST rich-text renderer (same-tab internal Next.js `<Link>` for parish paths/canonical hosts, new-tab for external URLs), `A-/A+` reader controls, optional **"Hymn for This Message"** Sing Along card (`linked_hymn_number`, offline-safe IndexedDB guard), 1-tap WhatsApp share, Memory Verse callout, optional YouTube iframe, optional `<audio preload="none">` + **Download MP3** (`?download=<slug>.mp3`) |
| `/hymns` | Dynamic RSC + IndexedDB | Bilingual EN/YO offline-first hymnal search, NFD matching, local bookmarks, "Now Singing" banner |
| `/hymns/[number]` | Dynamic RSC + IndexedDB | Distraction-free hymn reader (`EN/YO` toggle, `A-/A+` font scaler, unified on-device bookmark, WhatsApp share, offline fallback) |
| `/saved` | Server shell + Client localStorage | Private on-device "My Saved & Notes" hub (`noindex`): unified bookmarks & study notes, filter pills, live search, offline sermon cache indicators, `.txt` export |
| `/offline` | Static/RSC | PWA offline fallback screen linking to cached `/hymns` & `/give` |
| `/project/live` | Dynamic RSC + Realtime | Zero-chrome OBS Browser Source projection (`fullscreen`, transparent `lower_third`, `logo`, `blank`, corner QR) |
| `/events` | Dynamic RSC | Upcoming / Past filter tabs (`Africa/Lagos`), search, optional program `theme`, flyers |
| `/testimonies` | Dynamic RSC + Client Form | Public feed via `supabase.rpc('get_public_testimonies', ...)` + server-signed public audio playback (`7200s` TTL for approved + `audio_public_consent = true`) + no-login written/voice submission |
| `/prayer-request` | Client Form + Server Action | Confidential prayer request submission + Resend notification (`prayer@rccgmzp.com`) |
| `/welcome` | Client Form + Server Action | Digital First-Timer & New Convert welcome card (matching paper card) + automated Resend welcome email & pastoral alert |
| `/contact` | Client Form + Server Action | Contact submission + Resend notification (`info@rccgmzp.com`) + parish info |

### Admin & API Routes
| Route | Auth / Role | Purpose |
| :--- | :--- | :--- |
| `/admin/login` | Public (unauth) | Supabase SSR password sign-in |
| `/admin` | `super_admin` / `editor` | Dashboard summary counts |
| `/admin/sermons` (`/new`, `/[id]/edit`, `/segments`) | `super_admin` / `editor` | Word & Devotionals CRUD with Tiptap v3 rich-text editor, segment filtering, optional cover/MP3 uploads, and `/admin/sermons/segments` manager (`createWordSegmentAction`, `updateWordSegmentAction`, `reorderWordSegmentAction`, `toggleWordSegmentActiveAction`, `deleteWordSegmentAction`) |
| `/admin/hymns` (`/new`, `/[id]/edit`) | `super_admin` / `editor` | Bilingual Hymns CRUD + 3-mode Bulk JSON Importer (`english_only`, `yoruba_only`, `full_bilingual`) |
| `/admin/presenter` | `super_admin` / `editor` | Media Desk OBS Live Presenter console (Sunday Queue, Hymn Slides with Clear Hymn, Service Slides deck, Video News remote player, Cleanup Banner, hotkeys) |
| `/admin/events` (`/new`, `/[id]/edit`) | `super_admin` / `editor` | Events CRUD (including `theme`) + flyer upload |
| `/admin/gallery` | `super_admin` / `editor` | Gallery upload (`<= 400 KB` target WebP / `<= 512 KB` WebP or JPEG) & ordering |
| `/admin/testimonies` | `super_admin` / `editor` | Moderation queue with private signed-URL audio playback (`3600s` TTL), editable `pulpit_summary`, 1-click `Delete Audio`, storage budget & `>24h` orphan cleanup, client-side `@react-pdf/renderer` A4 Pulpit PDF export, batch **"Mark Read in Service"** |
| `/admin/inbox` | `super_admin` / `editor` | Confidential Prayer Requests & Contact Messages tabs |
| `/admin/first-timers` | `super_admin` / `editor` | Evangelism & Follow-Up console (status transitions, counseling/birthday filters, 1-tap WhatsApp & `tel:`, follow-up notes, Paper Card entry modal) |
| `/admin/notifications` | `super_admin` / `editor` | OneSignal push broadcast composer, presets & immutable WAT delivery history |
| `GET /api/health` | Public | Readiness check returning `{ status: "ok", timestamp, env }` |
| `GET /api/hymns/version` | Public (Edge CDN) | Catalog version check (`count` + `maxUpdatedAt` + `ETag`, invalidated via `revalidateTag("hymns")`) |
| `GET /api/hymns/catalog` | Public (Edge CDN) | Full published hymnal JSON for atomic IndexedDB reconciliation (`ETag` / `304`) |
| `GET /api/projection/active` | Public (Edge CDN) | Lightweight active sanctuary hymn endpoint (`s-maxage=10`, zero congregation WebSockets) |
| `POST /api/admin/hymns/import` | Authenticated (`requireActiveAdminApi`) | Dry-run preview & chunked commit endpoint for 3-mode bulk JSON imports |
| `PATCH /api/admin/presenter/state` | Authenticated (`requireActiveAdminApi`) | Persists `live_projection_state` (`id = 1`) with monotonic `revision` guard and automatic `slides/*` & `videos/*` orphan cleanup |
| `POST /api/admin/presenter/media/sign` | Authenticated (`requireActiveAdminApi`) | Issues short-lived signed upload URLs for `projection-media` (5 MB images under `slides/`, 45 MB MP4/WebM videos under `videos/`) |
| `DELETE /api/admin/presenter/media` | Authenticated (`requireActiveAdminApi`) | Purges announcement video (`delete_video`), removes slide graphic (`delete_slide_image`), or resets service (`end_service_reset`) |
| `POST /api/testimonies/audio/sign` | Public (honeypot + rate-limited) | Validates MIME/size/duration (`<= 3 MB`, `<= 185s`), normalizes codec suffixes, enforces production fail-closed `testimony_audio_sign` rate limit (`10` / `900s`), and issues a `service_role` signed upload URL under `audio/<uuid>.<ext>` in private bucket `testimony-audio` |
| `POST /api/reactions/amen` | Public (rate-limited + `mzp_vid` cookie) | Validates `{ targetType, targetId }`, enforces production fail-closed `amen_reaction` rate limit (`30` / `60s`), hashes anonymous `mzp_vid` (`HttpOnly`, `SameSite=Lax`, `Secure` on Vercel/non-loopback prod) via domain-separated HMAC-SHA256, calls `toggle_amen_reaction` RPC (`404` anti-probing on non-public rows), and calls `revalidatePath` |
| `POST /api/admin/logout` | Authenticated | Signs out Supabase SSR session and sends `Clear-Site-Data: "cookies", "storage", "cache"` |

> [!NOTE]
> There is intentionally **no** `/api/admin/testimonies/pdf` server route. Pulpit PDF generation runs entirely client-side inside `/admin/testimonies` via `@react-pdf/renderer` (`pdf(...).toBlob()`) to avoid Next.js 15 serverless bundling issues on Vercel Hobby.

---

## 2. Critical `anon` Insert & Public Read Contracts

### 2.1 No `.select()` Chaining on `anon` Inserts (Mandatory Guardrail)
Because `anon` holds **`INSERT`-only** privileges on `public.testimonies`, `public.prayer_requests`, and `public.contact_messages`:
- Server Actions or client calls using the `anon` Supabase client **MUST NEVER** chain `.select()` after `.insert(...)`.
- Always execute plain `.insert(payload)` and inspect `{ error }` only:
  ```ts
  const { error } = await supabase.from('testimonies').insert(payload);
  ```
- Chaining `.select()` triggers PostgREST `INSERT ... RETURNING *`, which fails with PostgreSQL `42501 permission denied` because `anon` lacks `SELECT` privilege.

### 2.2 Public Testimonies Query Contract
- `/testimonies` fetches approved online testimonies exclusively via:
  ```ts
  const { data, error } = await supabase.rpc('get_public_testimonies', {
    p_limit: 50,
    p_offset: 0,
  });
  ```
- Returned fields: `id`, `display_name` (`'Anonymous Member'` when `is_anonymous = true`), `category`, `title`, `body`, `created_at`, `submission_type`, `audio_duration_seconds` (`NULL` unless `has_public_audio = true`), `pulpit_summary`, `has_public_audio`, `amen_count`. Never returns `audio_storage_path`, `audio_mime_type`, or `audio_size_bytes`.

### 2.3 Sermon MP3 Download URL Contract
- Whenever `sermon.audio_mp3_url` is present on `/sermons/[slug]`, render both `<audio controls preload="none">` and an explicit **Download MP3** anchor (`<a href={downloadUrl}>`) where `downloadUrl` appends Supabase Storage's `?download=${sermon.slug}.mp3` query parameter (preserving existing query parameters via `URL`) so cross-origin browsers trigger a file download with `Content-Disposition: attachment`.

---

## 3. Server Actions & Zod Validation Contracts

### Common Action Result Shape
```ts
export type ActionResult<T = void> =
  | { ok: true; data?: T; message: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };
```

### 3.1 Public Form Contracts (Zod + Honeypot + Postgres RPC Rate Limit)
1. **`submitTestimonyAction` (`src/app/(public)/testimonies/actions.ts`)**
   - Zod fields: `author_name` (min 2, max 120), `author_email` (optional email), `author_phone` (optional string max 40), `category` (enum of 7 categories), `title` (min 4, max 140), `submission_type` (`written | audio | both`), `body` (20..4000 for `written`; optional/nullable for `audio`/`both`), `audio_storage_path` (`audio/<uuid>.<ext>`), `audio_mime_type` (normalized base MIME matching extension), `audio_duration_seconds` (`1..185`), `audio_size_bytes` (`1..3145728`), `is_anonymous`, `consent_read_in_service`, `consent_publish_online`, `audio_public_consent` (requires `consent_publish_online = true`), `website_hp` (must be empty).
   - Rate limit bucket: `'testimony'`, limit `5` per `900` seconds (`15` min) per HMAC-SHA256 IP hash (production fail-closed).
   - Verifies uploaded audio objects server-side via `storage.from('testimony-audio').info(path)` (existence, real byte size, real MIME + extension match) before plain `.insert({ ..., status: 'pending', is_read_in_service: false })` via `anon` client (no `.select()`). Triggers non-blocking Resend pastoral notification (`TESTIMONY_RESEND_TIMEOUT_MS = 8000`) highlighting format, duration, and voice consent choice without signed audio URLs.
2. **`submitPrayerRequestAction` (`src/app/prayer-request/actions.ts`)**
   - Zod fields: `requester_name` (optional), `requester_email` (optional email), `requester_phone` (optional), `is_anonymous` (boolean), `request_body` (min 10, max 4000), `website_hp` (empty).
   - Rate limit bucket: `'prayer'`, limit `5` per `900` seconds.
   - Plain `.insert({ ..., is_confidential: true, status: 'new' })` + Resend email to `PRAYER_INBOX_EMAIL` (`prayer@rccgmzp.com`).
3. **`submitContactMessageAction` (`src/app/contact/actions.ts`)**
   - Zod fields: `sender_name` (min 2, max 120), `sender_email` (required email), `sender_phone` (optional), `subject` (min 3, max 150), `message_body` (min 10, max 4000), `website_hp` (empty).
   - Rate limit bucket: `'contact'`, limit `5` per `900` seconds.
   - Plain `.insert({ ..., status: 'new' })` + Resend email to `INFO_INBOX_EMAIL` (`info@rccgmzp.com`).
4. **`submitFirstTimerAction` (`src/app/(public)/welcome/actions.ts`)**
   - Zod fields (`publicFirstTimerSchema`): required `visit_type` (`first_timer | new_convert | both`), `full_name` (2–120), `phone` (7–30, >= 7 digits); optional `title`, `email`, paired `birth_month`/`birth_day` (valid calendar days), `age_group`, `marital_status`, `occupation`, `home_address`, `nearest_bus_stop`, `time_available_at_home`, `needs_counseling`, `is_born_again`, progressive `born_again_when`/`born_again_where` (stripped to `null` if `is_born_again !== true`), `website_hp` (empty).
   - Rate limit bucket: `'first_timer'`, limit `12` per `900` seconds (sanctuary Wi-Fi safe).
   - Direct `anon` table privileges on `public.first_timers` are revoked (`0010`); validated, rate-limited `/welcome` writes execute server-side via `service_role` omitting `visit_date` (uses PostgreSQL `Africa/Lagos` date default) and pinning `entry_source = 'web_qr'`, `follow_up_status = 'new'`, and admin fields `NULL`.
   - Non-blocking Resend notifications (`RESEND_REQUEST_TIMEOUT_MS = 5000` `AbortController` timeout): card confirmation always succeeds when DB write succeeds, and `emailSent` reflects whether the visitor welcome email actually dispatched.

### 3.2 Zero-Cost Postgres Rate Limiting Helper (`src/lib/security/rate-limit.ts`)
- Extracts client IP from `x-forwarded-for` (first hop) or `x-real-ip` in Next.js `headers()`.
- Computes `ip_hash = HMAC-SHA256(RATE_LIMIT_SALT, ip)` in Node `crypto`.
- Invokes `supabaseAdmin.rpc('check_rate_limit', { p_bucket, p_ip_hash, p_limit, p_window_seconds })` using `service_role` client.
- Returns `{ allowed: boolean }`; rejects with friendly throttle error when `false`.

### 3.3 Admin CRUD Server Actions (`src/app/admin/(dashboard)/*/actions.ts`)
- Every admin action calls `requireActiveAdmin()` first, validates input with Zod, executes parameterized Supabase mutations under the authenticated SSR client, and calls `revalidatePath(...)` for affected public/admin routes.
- **Sermons & Devotionals (`sermonFormSchema` + `richTextDocSchema`):** Requires `title`, `preacher`, `sermon_date`, and `>= 20` plain-text characters (from validated `content_json` Tiptap AST or `devotional_text`). `segment_id` defaults to the seeded `sermons` segment if omitted. `scripture_reference`, `memory_verse`, `attribution`, `linked_hymn_number` (integer `1..9999` FK to `public.hymns.hymn_number`, selected via searchable admin picker), `youtube_url`, `cover_image_url`, and `audio_mp3_url` are `.nullable().optional()`. Rich-text links strictly permit safe internal parish paths (e.g. `/hymns/409`, plus canonical `https://rccgmzp.com` / `https://www.rccgmzp.com` URLs normalized to relative paths rendered as same-tab Next.js `<Link>`) and external `https:`, `http:`, and `mailto:` URLs (rejecting protocol-relative `//`, backslashes, and control chars), enforcing a 200 KB payload budget, depth `<= 8`, and node count `<= 2000`.
- **Word Segments (`wordSegmentBaseSchema`):** Enforces unique kebab-case slug (`^[a-z0-9]+(?:-[a-z0-9]+)*$`), `name` (`2..80`), compact `short_label` (`2..32`), `sort_order` (`0..9999`), system segment immutability (`is_system` / `sermons` active lock), and `ON DELETE RESTRICT` when posts are attached.
- **Events (`eventSchema`):** Requires `title`, `description`, `start_at`, `location`. `theme`, `end_at`, `flyer_image_url` are `.nullable().optional()`.
- **Push Notifications (`broadcastNotificationSchema` + `sendBroadcastNotificationAction`):** Requires active admin session, validates audience (`all | daily_devotional | sermons | events | announcements`), title (`3..65`), body (`5..180`), and same-origin relative path (`normalizeSafeParishPath`), then dispatches via `src/lib/push/onesignal.ts` (`POST https://api.onesignal.com/notifications?c=push`) and logs to `public.push_notification_logs`. Sermons and Events actions also support opt-in `notify_subscribers` post-save triggers (non-blocking; `?push=` appended only when opt-in publish notify was requested).
- **Testimonies Moderation:** `updateTestimonyStatusAction(id, 'pending' | 'approved' | 'archived')`, `updateTestimonyPulpitSummaryAction(id, summary)`, `deleteTestimonyAudioAction(id)` (enforces `NO_TEXT_REMAINING` before deleting from Storage), `deleteTestimonyAction(id)` (removes Storage object first, ignoring already-absent objects), `cleanupOrphanedTestimonyAudioAction()` (deletes unreferenced `audio/<uuid>.<ext>` objects older than 24h), `markTestimoniesReadAction(ids: string[])`, and `unmarkTestimonyReadAction(id)`.
