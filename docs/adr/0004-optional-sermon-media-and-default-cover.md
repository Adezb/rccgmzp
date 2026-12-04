# ADR-0004: Optional Sermon Media, Default Cover & Explicit MP3 Download

- **Status:** Accepted
- **Date:** 2026-11-24

## Context
Pastors and parish editors often prepare written Sunday devotionals or midweek Wisdom Class notes before video or audio recordings are edited—or publish text-only devotionals indefinitely. Conversely, congregants on mobile data frequently want to download sermon MP3s directly for offline listening.

## Decision
1. In `public.sermons` and `sermonSchema`, `youtube_url`, `cover_image_url`, and `audio_mp3_url` are strictly **optional** (`NULL` allowed). Only `title`, `preacher`, `scripture_reference`, `sermon_date`, and `devotional_text` are required to publish.
2. Whenever `cover_image_url` is `null`, UI views MUST render `/images/default-sermon-cover.webp`.
3. On `/sermons/[slug]`, render the YouTube `<iframe>` (`youtube-nocookie.com`) ONLY when `youtube_url` is present, and render `<audio controls preload="none">` + an explicit **Download MP3** button ONLY when `audio_mp3_url` is present.
4. For the **Download MP3** button, append Supabase Storage's `?download=<slug>.mp3` query parameter so cross-origin browsers receive `Content-Disposition: attachment` and trigger an actual file download rather than navigating to a media player tab.

## Consequences
- Zero editorial bottleneck when video/audio files are unavailable.
- Reliable cross-origin MP3 file downloads on desktop and mobile browsers.
