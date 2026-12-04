# ADR-0005: Client-Side A4 Pulpit PDF Generation via `@react-pdf/renderer`

- **Status:** Accepted
- **Date:** 2026-11-24

## Context
During Sunday services, parish ministers need a clean, large-print A4 sheet of approved testimonies consented for reading at the pulpit (`consent_read_in_service = true`), including testimonies whose authors opted out of online publishing (`consent_publish_online = false`). Running `@react-pdf/renderer` inside Next.js 15 Server Actions or Route Handlers on Vercel Hobby introduces serverless bundle-size and native-dependency risks.

## Decision
1. Generate the A4 Pulpit PDF **client-side** inside `/admin/testimonies` using `@react-pdf/renderer`'s `pdf(<PulpitTestimoniesDocument ... />).toBlob()` and a browser Blob download trigger (`rccg-mzp-pulpit-testimonies-YYYY-MM-DD.pdf`). Do NOT create a server PDF API route.
2. Support two export selection modes in `/admin/testimonies`:
   - **Unread Service Queue:** All testimonies with `status = 'approved' AND consent_read_in_service = true AND is_read_in_service = false` (explicitly including rows where `consent_publish_online = false`).
   - **Manual Checkbox Selection:** Any manually checked approved service-consented testimonies (`consent_read_in_service = true`, regardless of `consent_publish_online`).
3. Always mask `author_name` as `"Anonymous Member"` in the generated PDF when `is_anonymous = true`.
4. Ensure `next.config.ts` CSP allows `blob:` and `data:` in `connect-src` / `worker-src` / `img-src` as required by `@react-pdf/renderer`'s browser PDF generation.

## Consequences
- Zero Vercel Hobby serverless cold-start or bundling failures.
- Pastors get instant, privacy-compliant, large-print pulpit sheets tailored to each Sunday service.
