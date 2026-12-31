# 08 — Micro-Phased Gated Delivery Plan & Cutover Roadmap

> [!IMPORTANT]
> **Target Cutoff:** All migration, DNS cutover, and 48–72h production verification steps MUST complete prior to **December 17, 2026** (target soak window: **Dec 10–14, 2026**).

---

## 1. Sequential Micro-Phase Schedule & Gates

| Phase | Scope | Verification Gate Criteria | Gate |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Planning Pack (`docs/00`–`08`, `docs/adr/0001`–`0005`), live `rccg-mzp` baseline check, `AGENTS.md` sync | All 15 docs/ADRs verified; zero app code or migrations created | **🚦 Gate 0** |
| **Phase 1A** | Next.js 15 scaffold, strict TS, security headers (CSP with `blob:`/`data:`), `.env.example` (`RATE_LIMIT_SALT`), `/api/health` | `typecheck`, `lint`, `build`, `/api/health` `200 OK` | **🚦 Gate 1A** |
| **Phase 1B** | `0001_initial_schema.sql` applied via `supabase/apply_migration` to `pealdguwxukufodoupbp` (7 tables + `events.theme`, `private.rate_limits`, `get_public_testimonies` + `check_rate_limit` RPCs, `REVOKE`/`GRANT`, role-scoped RLS, 4 storage buckets with `512 KB` WebP/JPEG & `25 MB` MP3 limits) | `list_tables`, `list_migrations`, `get_advisors`, `role_table_grants`, `pg_policies` verified | **🚦 Gate 1B** |
| **Phase 1C** | Supabase SSR Auth, `/admin/login`, middleware protecting `/admin/*`, `/api/admin/logout` (`Clear-Site-Data`) | Auth redirect, inactive-admin rejection, `typecheck`, `lint` | **🚦 Gate 1C** |
| **Phase 2A** | Design tokens, reusable UI primitives (`CopyButton`, `ToastRegion`, `ModalDialog`), sticky header + `<dialog>` mobile drawer, footer attribution | Keyboard nav, `360px`–`1440px+` layout, WCAG contrast, `typecheck`, `lint`, `build` | **🚦 Gate 2A** |
| **Phase 2B** | Home Page (`/`) — 2-slide Hero (Obadiah 1:17 + Zion Basilica), 4 quick-action cards, exact Service Schedule (Regular + First Sundays/Thursdays HQ streams), Google Map, Latest Sermon | Schedule accuracy, carousel a11y, LCP `fetchpriority`, `typecheck`, `lint`, `build` | **🚦 Gate 2B** |
| **Phase 2C** | About (`/about` + Lightbox), Departments (`/departments` — exact 11 departments + 3-step guide), Giving (`/give` — Ecobank & Jubilee-Life + copy buttons) | Exact department names & bank digits, copy announcements, lightbox a11y | **🚦 Gate 2C** |
| **Phase 3A** | Sermons (`/sermons`, `/sermons/[slug]`, `/admin/sermons`) — optional media rule, default cover, conditional YouTube/MP3 + Download MP3 (`?download=<slug>.mp3`) | Text-only devotional publish, MP3 download param, `25 MB` cap | **🚦 Gate 3A** |
| **Phase 3B** | Events (`/events` with `theme` & Upcoming/Past filter in `WAT`, `/admin/events`) & Admin Gallery (`/admin/gallery`) with WebP compression | `Africa/Lagos` date filters, `theme` CRUD, `<= 400 KB` WebP / `<= 512 KB` fallback upload | **🚦 Gate 3B** |
| **Phase 4A** | Public Testimonies (`/testimonies`) — `get_public_testimonies` RPC feed + no-login form (`website_hp`, `check_rate_limit`, plain `.insert()` without `.select()`) | Zero PII leakage, anonymous masking, pending default | **🚦 Gate 4A** |
| **Phase 4B** | Admin Testimonies (`/admin/testimonies`) — Approve/Archive, client-side `@react-pdf/renderer` `pdf().toBlob()` A4 Pulpit PDF (unread-all OR checkbox-selected, including non-online-published service-consented items), batch "Mark Read in Service" | Client PDF download works without SSR bundling errors, atomic batch mark-read | **🚦 Gate 4B** |
| **Phase 4C** | Prayer Request (`/prayer-request`), Contact (`/contact`), Resend (`prayer@` & `info@rccgmzp.com`), `/admin/inbox` | Plain `.insert()`, Resend dispatch, zero `anon` `SELECT` verified | **🚦 Gate 4C** |
| **Phase 5A** | Vitest unit + live `rccg-mzp` RLS/`GRANT` integration suite + Playwright E2E (`360px` & `1440px`) | All static, unit, integration, and E2E checks pass with zero test residue | **🚦 Gate 5A** |
| **Sprint 1.5** | `0003_presenter_custom_slides_and_media.sql`, `sw.js` `v2` (RSC + route chunk warming + lightweight offline cards), tabbed Live Presenter (Clear Hymn, Order-of-Service Custom Slide Deck, Video News signed uploader & compulsory cleanup) | `typecheck`, `lint`, `build`, `get_advisors`, Vitest unit + integration, Playwright offline + OBS E2E pass | **🚦 Gate 1.5** |
| **Sprint 1.5b** | `0004_presenter_xxl_and_anthem.sql`, 13-item General + Youth Sunday templates with cap-safe deduplication, permanent 9-slide Church Anthem deck (`CHANT:`/`RESPONSE:` + `HAND IN HAND`), `XXL` (`xxlarge`) typography & dual-axis `ResizeObserver`, widened responsive Presenter layout | `typecheck`, `lint`, `build`, `get_advisors`, Vitest unit + integration, Playwright `1280px`/`1440px` + `XXL` + Anthem E2E pass | **🚦 Gate 1.5b** |
| **Sprint 2A** | `0005_word_segments_and_rich_content.sql`, database-driven `word_segments` manager (`/admin/sermons/segments`), Tiptap v3 rich-text editor (`RichTextEditor`), pure Server AST renderer (`RichTextRenderer`), `/sermons` segment tabs + Daily Devotional spotlight, `A-/A+` & WhatsApp reader controls (`WordReaderShell`), `sw.js` `v3` protected-core caching | `typecheck`, `lint`, `build` (0 KB Tiptap on `/sermons`), `get_advisors`, Vitest unit + live RLS/FK integration, Playwright `360px`/`1440px` Word Hub E2E pass | **🚦 Gate 2A-Word** |
| **Sprint 3A** | `0009_first_timers_and_welcome_qr.sql`, Digital First-Timer & New Convert card (`/welcome`), non-blocking Resend welcome email & pastoral alerts, OBS `Welcome` QR overlay + `Q` cycle, `/admin/first-timers` follow-up console (WhatsApp outreach, counseling/birthday filters, Paper Card modal), `sw.js` `v4` | `typecheck`, `lint`, `build`, `get_advisors`, Vitest unit + live `first_timers` RLS/`GRANT` integration, Playwright `/welcome` + OBS `/project/live` + `/admin/first-timers` E2E pass | **🚦 Gate 3A-Welcome** |
| **Sprint 3B** | `0013_audio_testimonies.sql`, private `testimony-audio` bucket (`3 MB`, zero `anon` policies), `POST /api/testimonies/audio/sign`, cross-platform `MediaRecorder` + file upload fallback (`AudioRecorderField`), `microphone=(self)`, optional `audio_public_consent`, non-blocking Resend pastoral alerts, admin moderation player, `pulpit_summary`, 1-click `Delete Audio`, orphan cleanup (`>24h`), updated Pulpit PDF | `typecheck`, `lint`, `build`, `get_advisors`, Vitest unit + live `testimony-audio`/RLS integration, Playwright `/testimonies` + `/admin/testimonies` E2E pass | **🚦 Gate 3B-Audio** |
| **Sprint 3C** | `0014_micro_engagement_amen.sql`, cached `amen_count` on `sermons` & `testimonies` (+ `get_public_testimonies`), private `public.amen_reactions` ledger & `AFTER DELETE` triggers, atomic `toggle_amen_reaction` RPC, rate-limited `POST /api/reactions/amen` (`mzp_vid` HttpOnly cookie + HMAC-SHA256 + `revalidatePath`), optimistic `<AmenButton />` with same-page sync, strictly on-device bookmarks & `<PersonalSermonNotes />` (with unmount/`pagehide` flush + legacy IndexedDB hymn bookmark bridge), `/saved` hub + `.txt` export, minimal SW `v4` `/saved` caching | `typecheck`, `lint`, `build`, `get_advisors`, Vitest unit + live `0014` RLS/RPC integration, Playwright `/saved` + Amen + desktop header + SW `v4` E2E pass | **🚦 Gate 3C-Engage** |
| **Phase 5B** | Production deploy, Qservers Webmail backup, WordPress `wp-content/uploads` media & content migration, Zoho Mail + Resend DNS, Qservers hosting cancellation before Dec 17, 2026 | `docs/09-cutover-runbook.md` & `docs/10-launch-verification.md` complete | **🚦 Gate 5B** |

---

## 2. Phase 5B Pre-Cutover & Qservers Decommission Checklist (Summary)

1. **Qservers Webmail Backup (Before MX Changes):** Export/backup existing mailboxes (`admin@rccgmzp.com`, `info@rccgmzp.com`, `prayer@rccgmzp.com`) via IMAP/Roundcube MBOX/PST archive.
2. **WordPress Media & Initial Content Migration:** Extract assets from Qservers `wp-content/uploads` (parish logo, Zion Basilica 3D render, gallery photos, event flyers), optimize and upload to Supabase Storage buckets, and seed initial sermons/events.
3. **DNS & Email Configuration:**
   - Zoho Mail: `MX`, `TXT` domain verification, `SPF`, `DKIM`, `DMARC`.
   - Resend: Dedicated subdomain `send.rccgmzp.com` (`DKIM`, `SPF`, `MX`) isolated from root Zoho `MX`/`SPF`.
   - Vercel Hobby: Lower DNS TTL 48h prior, bind `rccgmzp.com` / `www.rccgmzp.com`, verify SSL and Supabase Auth redirect URLs.
4. **48–72 Hour Soak Verification & Qservers Cancellation (Before Dec 17, 2026):**
   - Take full final cPanel/WordPress backup archive.
   - Cancel **Starter Pack**, **both Hosting Addons**, and **Comodo PositiveSSL Certificate** on Qservers.
   - **Retain ONLY Domain Renewal + DNS Management** for `rccgmzp.com`.
