# ADR-0003: Client-Side WebP Compression & Storage Bucket Fallback Tolerance

- **Status:** Accepted
- **Date:** 2026-11-24

## Context
Supabase Free tier provides 1 GB of object storage. Uncompressed smartphone photos (3–8 MB each) uploaded to gallery items, event flyers, or sermon covers would rapidly exhaust storage and degrade mobile LCP/bandwidth. However, older mobile Safari/Android browsers occasionally lack `HTMLCanvasElement.toBlob('image/webp')` encoding support and fall back to JPEG.

## Decision
1. Compress all admin-uploaded images client-side (`src/lib/media/compress-image.ts`) before upload: resize to `maxWidth: 1600px` and iteratively encode as **WebP** targeting `<= 400 KB` (falling back to JPEG `<= 512 KB` if WebP encoding is unavailable).
2. Configure Supabase Storage image buckets (`sermon-covers`, `event-flyers`, `gallery-media`) with `file_size_limit = 524288` (`512 KB`) and `allowed_mime_types = ARRAY['image/webp', 'image/jpeg']`.
3. Configure `sermon-audio` with `file_size_limit = 26214400` (`25 MB`) and `allowed_mime_types = ARRAY['audio/mpeg']`.
4. Grant `authenticated` active admins `SELECT, INSERT, UPDATE, DELETE` policies on `storage.objects` for reliable upserts and asset cleanup.
5. Allow `blob:` and `data:` in `next.config.ts` CSP (`img-src`, `connect-src`) so client-side compression previews work seamlessly.

## Consequences
- Keeps storage usage minimal (hundreds of gallery/event assets fit within a fraction of 1 GB).
- Prevents hard upload failures for parish editors using mobile Safari/Android devices.
