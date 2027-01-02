# 04 — Data Model, ERD & PostgreSQL Privilege Matrix

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    ADMIN_PROFILES {
        uuid id PK
        text email UK
        text full_name
        text role
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    WORD_SEGMENTS {
        uuid id PK
        text slug UK
        text name
        text short_label
        text description
        int sort_order
        boolean is_active
        boolean is_system
        timestamptz created_at
        timestamptz updated_at
    }
    SERMONS {
        uuid id PK
        uuid segment_id FK
        text slug UK
        text title
        text preacher
        text scripture_reference
        text memory_verse
        text attribution
        int linked_hymn_number FK
        date sermon_date
        text devotional_text
        jsonb content_json
        text youtube_url
        text cover_image_url
        text audio_mp3_url
        int amen_count
        boolean is_published
        uuid created_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    EVENTS {
        uuid id PK
        text slug UK
        text title
        text theme
        text description
        timestamptz start_at
        timestamptz end_at
        text location
        text flyer_image_url
        boolean is_featured
        boolean is_published
        uuid created_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    GALLERY_ITEMS {
        uuid id PK
        text title
        text caption
        text category
        text image_url
        int display_order
        boolean is_published
        uuid created_by FK
        timestamptz created_at
    }
    TESTIMONIES {
        uuid id PK
        text author_name
        text author_email
        text author_phone
        text category
        text title
        text body
        text submission_type
        text audio_storage_path
        text audio_mime_type
        int audio_duration_seconds
        int audio_size_bytes
        boolean audio_public_consent
        text pulpit_summary
        boolean is_anonymous
        boolean consent_read_in_service
        boolean consent_publish_online
        int amen_count
        text status
        boolean is_read_in_service
        timestamptz read_in_service_at
        timestamptz created_at
        timestamptz updated_at
    }
    PRAYER_REQUESTS {
        uuid id PK
        text requester_name
        text requester_email
        text requester_phone
        boolean is_anonymous
        text request_body
        boolean is_confidential
        text status
        timestamptz created_at
    }
    CONTACT_MESSAGES {
        uuid id PK
        text sender_name
        text sender_email
        text sender_phone
        text subject
        text message_body
        text status
        timestamptz created_at
    }
    PRIVATE_RATE_LIMITS {
        text bucket PK
        text ip_hash PK
        timestamptz window_start PK
        int request_count
    }
    HYMNS {
        uuid id PK
        int hymn_number UK
        text category
        text author
        text tune
        text title_en
        jsonb stanzas_en
        jsonb chorus_en
        text title_yo
        jsonb stanzas_yo
        jsonb chorus_yo
        boolean is_published
        uuid created_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    LIVE_PROJECTION_STATE {
        int id PK
        text mode
        int active_hymn_number FK
        text language
        text slide_type
        int stanza_index
        jsonb custom_notice
        jsonb custom_slides
        text active_custom_slide_id
        jsonb video_announcement
        text qr_overlay
        text font_scale
        jsonb queue
        bigint revision
        uuid updated_by FK
        timestamptz updated_at
    }

    PUSH_NOTIFICATION_LOGS {
        uuid id PK
        text topic
        text title
        text body
        text target_url
        text source_type
        uuid source_id
        text onesignal_notification_id
        text status
        text error_message
        uuid sent_by FK
        timestamptz created_at
    }
    FIRST_TIMERS {
        uuid id PK
        text visit_type
        date visit_date
        text title
        text full_name
        text phone
        text email
        smallint birth_day
        smallint birth_month
        text age_group
        text marital_status
        text occupation
        text home_address
        text nearest_bus_stop
        text time_available_at_home
        boolean needs_counseling
        boolean is_born_again
        text born_again_when
        text born_again_where
        text entry_source
        text follow_up_status
        text follow_up_notes
        timestamptz contacted_at
        uuid handled_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    AMEN_REACTIONS {
        text target_type PK
        uuid target_id PK
        text voter_hash PK
        timestamptz created_at
    }

    ADMIN_PROFILES ||--o{ SERMONS : "authors"
    WORD_SEGMENTS ||--o{ SERMONS : "categorizes"
    ADMIN_PROFILES ||--o{ EVENTS : "creates"
    ADMIN_PROFILES ||--o{ GALLERY_ITEMS : "uploads"
    ADMIN_PROFILES ||--o{ HYMNS : "manages"
    ADMIN_PROFILES ||--o{ LIVE_PROJECTION_STATE : "controls"
    ADMIN_PROFILES ||--o{ PUSH_NOTIFICATION_LOGS : "dispatches"
    ADMIN_PROFILES ||--o{ FIRST_TIMERS : "follows_up"
    HYMNS ||--o{ LIVE_PROJECTION_STATE : "projects"
    HYMNS ||--o{ SERMONS : "attached_to"
```

---

## 2. Explicit `REVOKE` / `GRANT` Matrix (Mandatory Post-Oct 30, 2026 Rule)

All `public` objects start with `REVOKE ALL ... FROM PUBLIC, anon, authenticated;` and `REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;`:

| Object | `PUBLIC` | `anon` | `authenticated` | `service_role` |
| :--- | :--- | :--- | :--- | :--- |
| `SCHEMA private` | NONE | NONE | NONE | Full |
| `private.rate_limits` | NONE | NONE | NONE | Full (via RPC) |
| `public.word_segments` | NONE | `SELECT` | `SELECT, INSERT, UPDATE, DELETE` | Full |
| `public.sermons` | NONE | `SELECT` | `SELECT, INSERT, UPDATE, DELETE` | Full |
| `public.events` | NONE | `SELECT` | `SELECT, INSERT, UPDATE, DELETE` | Full |
| `public.gallery_items` | NONE | `SELECT` | `SELECT, INSERT, UPDATE, DELETE` | Full |
| `public.hymns` | NONE | `SELECT` | `SELECT, INSERT, UPDATE, DELETE` | Full |
| `public.live_projection_state` | NONE | `SELECT` | `SELECT, UPDATE` | Full |
| `public.push_notification_logs` | NONE | **NONE** | `SELECT, INSERT` (immutable) | Full |
| `public.testimonies` (base) | NONE | **`INSERT` ONLY** (zero `SELECT`) | `SELECT, INSERT, UPDATE, DELETE` | Full |
| `public.prayer_requests` | NONE | **`INSERT` ONLY** (zero `SELECT`) | `SELECT, INSERT, UPDATE, DELETE` | Full |
| `public.contact_messages` | NONE | **`INSERT` ONLY** (zero `SELECT`) | `SELECT, INSERT, UPDATE, DELETE` | Full |
| `public.first_timers` | NONE | **NONE** (migration `0010`) | `SELECT, INSERT, UPDATE, DELETE` | Full |
| `public.amen_reactions` | NONE | **NONE** (migration `0014`) | **NONE** | `SELECT, INSERT, DELETE` |
| `public.admin_profiles` | NONE | **NONE** | `SELECT, INSERT, UPDATE, DELETE` | Full |
| `public.get_public_testimonies(...)` | NONE | `EXECUTE` | `EXECUTE` | `EXECUTE` |
| `public.is_active_admin()` | NONE | NONE | `EXECUTE` | `EXECUTE` |
| `public.is_super_admin()` | NONE | NONE | `EXECUTE` | `EXECUTE` |
| `public.check_rate_limit(...)` | NONE | NONE | NONE | `EXECUTE` |
| `public.toggle_amen_reaction(...)` | NONE | NONE | NONE | `EXECUTE` |

---

## 3. Public Testimonies Safe Access (`get_public_testimonies` RPC)

To eliminate any PII exposure on `public.testimonies` AND avoid `security_definer_view` warnings in `supabase/get_advisors`:
- `anon` has **zero `SELECT`** on base `public.testimonies`.
- `public.get_public_testimonies(p_limit int default 50, p_offset int default 0)` is defined as `SECURITY DEFINER`, `SET search_path = ''`, `STABLE`, returning `TABLE (id uuid, display_name text, category text, title text, body text, created_at timestamptz, submission_type text, audio_duration_seconds integer, pulpit_summary text, has_public_audio boolean, amen_count integer)`:
  - Projects `CASE WHEN t.is_anonymous THEN 'Anonymous Member' ELSE t.author_name END AS display_name`.
  - Masks `audio_duration_seconds` to `NULL` unless `audio_storage_path IS NOT NULL AND audio_public_consent = true`, and computes `has_public_audio` without ever returning `audio_storage_path`, `audio_mime_type`, or `audio_size_bytes`.
  - Filters strictly `WHERE t.status = 'approved' AND t.consent_publish_online = true`.
  - Orders by `t.created_at DESC` with clamped `LIMIT LEAST(GREATEST(p_limit, 1), 100)` and `OFFSET GREATEST(p_offset, 0)`.
  - Never selects or returns `author_email`, `author_phone`, `audio_storage_path`, or unmasked anonymous `author_name`.

---

## 4. Role-Scoped RLS Policy Matrix

Every table uses **separate policies explicitly scoped `TO anon` and `TO authenticated`** (never combining roles and never using `auth.role()`) so `anon` queries never evaluate `is_active_admin()` or `is_super_admin()`:

| Table | `TO anon` Policies | `TO authenticated` Policies |
| :--- | :--- | :--- |
| `word_segments` | `SELECT`: `is_active = true` | `SELECT, UPDATE (USING + WITH CHECK)`: `public.is_active_admin()`; `INSERT, DELETE`: `public.is_active_admin() AND is_system = false` |
| `sermons` | `SELECT`: `is_published = true` | `SELECT, INSERT, UPDATE (USING + WITH CHECK), DELETE`: `public.is_active_admin()` |
| `events` | `SELECT`: `is_published = true` | `SELECT, INSERT, UPDATE (USING + WITH CHECK), DELETE`: `public.is_active_admin()` |
| `gallery_items` | `SELECT`: `is_published = true` | `SELECT, INSERT, UPDATE (USING + WITH CHECK), DELETE`: `public.is_active_admin()` |
| `hymns` | `SELECT`: `is_published = true` | `SELECT, INSERT, UPDATE (USING + WITH CHECK), DELETE`: `public.is_active_admin()` |
| `live_projection_state` | `SELECT`: `id = 1` | `SELECT, UPDATE (id = 1, USING + WITH CHECK)`: `public.is_active_admin()` |
| `push_notification_logs` | *(None)* | `SELECT, INSERT (WITH CHECK)`: `(SELECT public.is_active_admin())` |
| `testimonies` | `INSERT`: `status = 'pending' AND is_read_in_service = false AND read_in_service_at IS NULL AND pulpit_summary IS NULL AND amen_count = 0 AND (consent_read_in_service = true OR consent_publish_online = true) AND (submission_type <> 'written' OR (body IS NOT NULL AND char_length(btrim(body)) >= 20))` | `SELECT, INSERT, UPDATE (USING + WITH CHECK), DELETE`: `public.is_active_admin()` |
| `amen_reactions` | *(None — zero `anon` policies; mutated only via `toggle_amen_reaction` RPC and delete triggers)* | *(None — zero `authenticated` policies)* |
| `prayer_requests` | `INSERT`: `status = 'new'` | `SELECT, INSERT, UPDATE (USING + WITH CHECK), DELETE`: `public.is_active_admin()` |
| `contact_messages` | `INSERT`: `status = 'new'` | `SELECT, INSERT, UPDATE (USING + WITH CHECK), DELETE`: `public.is_active_admin()` |
| `first_timers` | *(None)* (`anon` has zero table privileges via migration `0010`; `/welcome` writes execute via `submitFirstTimerAction` using `service_role` after honeypot + Zod + `check_rate_limit`) | `SELECT, INSERT, UPDATE (USING + WITH CHECK), DELETE`: `(SELECT public.is_active_admin())` |
| `admin_profiles` | *(None)* | `SELECT`: `id = (select auth.uid()) OR public.is_super_admin()`; `INSERT, UPDATE (USING + WITH CHECK), DELETE`: `public.is_super_admin()` |

---

## 5. Indexes, Triggers & Storage Buckets

### 5.1 Indexes & Trigger
- `public.set_updated_at()` (`SECURITY INVOKER`, `SET search_path = ''`) attached to `admin_profiles`, `word_segments`, `sermons`, `events`, `testimonies`, `hymns`, `live_projection_state`, and `first_timers`.
- `public.preserve_first_timer_contacted_at()` (`BEFORE UPDATE`, `SECURITY INVOKER`, `SET search_path = ''`) attached as `trg_first_timers_contacted_at` on `public.first_timers` to atomically apply `COALESCE(OLD.contacted_at, NEW.contacted_at, now())` on transitions out of `'new'` while preserving existing timestamps on subsequent status changes.
- `public.guard_system_word_segments()` (`BEFORE UPDATE`, `SECURITY INVOKER`, `SET search_path = ''`) blocks changing `is_system`, renaming system `slug`, or deactivating the core `sermons` segment.
- `public.set_default_sermon_segment()` (`BEFORE INSERT`, `SECURITY INVOKER`, `SET search_path = ''`) defaults omitted `segment_id` on `public.sermons` to the seeded `sermons` segment (`ON DELETE RESTRICT` FK).
- `public.cleanup_amen_reactions_on_delete()` (`AFTER DELETE`, `SECURITY DEFINER`, `SET search_path = ''`, `EXECUTE` revoked from `PUBLIC, anon, authenticated`) attached as `trg_sermons_cleanup_amen_reactions` and `trg_testimonies_cleanup_amen_reactions` to purge orphaned `public.amen_reactions` rows whenever a sermon or testimony is deleted.
- `public.toggle_amen_reaction(p_target_type, p_target_id, p_voter_hash)` (`SECURITY DEFINER`, `SET search_path = ''`, `EXECUTE` granted solely to `service_role`) locks publicly visible `sermons` / `testimonies` rows `FOR UPDATE`, preventing draft/pending probing and race-condition counter drift.
- `public.live_projection_state` is added to publication `supabase_realtime` (`id = 1` singleton row), enforcing `slide_type IN ('title', 'stanza', 'chorus', 'notice', 'custom', 'video', 'anthem')` (reusing `stanza_index` `0..8` for the built-in 9-slide Church Anthem), `qr_overlay IN ('none', 'hymns', 'give', 'testimonies', 'welcome')`, and `font_scale IN ('normal', 'large', 'xlarge', 'xxlarge')`.
- B-tree indexes: `word_segments(sort_order ASC, name ASC) WHERE is_active = true`, `word_segments(sort_order ASC, name ASC)`, `sermons(segment_id, is_published, sermon_date DESC)`, `sermons(linked_hymn_number) WHERE linked_hymn_number IS NOT NULL`, `sermons(is_published, sermon_date DESC)`, `events(is_published, start_at)`, `gallery_items(is_published, display_order, created_at DESC)`, `hymns(hymn_number ASC) WHERE is_published = true`, `hymns(is_published, updated_at DESC)`, `hymns(created_by)`, `live_projection_state(active_hymn_number)`, `live_projection_state(updated_by)`, `testimonies(status, consent_publish_online, created_at DESC)`, `testimonies(status, consent_read_in_service, is_read_in_service)`, `prayer_requests(status, created_at DESC)`, `contact_messages(status, created_at DESC)`, `first_timers(follow_up_status, visit_date DESC, created_at DESC)`, `first_timers(needs_counseling, follow_up_status) WHERE needs_counseling = true`, `first_timers(birth_month, birth_day) WHERE birth_month IS NOT NULL`, `first_timers(handled_by) WHERE handled_by IS NOT NULL`, `push_notification_logs(created_at DESC)`, `push_notification_logs(source_type, source_id, created_at DESC) WHERE source_id IS NOT NULL`, `push_notification_logs(sent_by) WHERE sent_by IS NOT NULL`, `private.rate_limits(window_start)`.

### 5.2 Storage Buckets (`storage.buckets` + `storage.objects`)
| Bucket ID | Public Read | Size Limit | Allowed MIME Types | Admin Policy (`storage.objects`) |
| :--- | :--- | :--- | :--- | :--- |
| `sermon-covers` | `true` | `524288` (512 KB) | `['image/webp', 'image/jpeg']` | `TO authenticated`: `SELECT, INSERT, UPDATE, DELETE` via `is_active_admin()` |
| `event-flyers` | `true` | `524288` (512 KB) | `['image/webp', 'image/jpeg']` | `TO authenticated`: `SELECT, INSERT, UPDATE, DELETE` via `is_active_admin()` |
| `gallery-media` | `true` | `524288` (512 KB) | `['image/webp', 'image/jpeg']` | `TO authenticated`: `SELECT, INSERT, UPDATE, DELETE` via `is_active_admin()` |
| `sermon-audio` | `true` | `26214400` (25 MB) | `['audio/mpeg']` | `TO authenticated`: `SELECT, INSERT, UPDATE, DELETE` via `is_active_admin()` |
| `projection-media` | `true` | `47185920` (45 MB; API enforces 5 MB on `slides/*`, 45 MB on `videos/*`) | `['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']` | `TO authenticated`: `SELECT, INSERT, UPDATE, DELETE` via `is_active_admin()` |
| `testimony-audio` | **`false`** (private) | `3145728` (3 MB) | `['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/x-m4a', 'audio/aac', 'audio/wav', 'audio/wave', 'audio/x-wav']` | Zero `anon` policies; `TO authenticated`: `SELECT, DELETE` only via `is_active_admin()` (uploads strictly via server-signed upload URL) |
