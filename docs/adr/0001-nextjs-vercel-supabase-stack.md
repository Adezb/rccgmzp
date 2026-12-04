# ADR-0001: Next.js 15 on Vercel Hobby + Supabase (`rccg-mzp`) + Zero-Cost Vendors

- **Status:** Accepted
- **Date:** 2026-11-24

## Context
RCCG Mount Zion Parish requires a modern, accessible, low-maintenance web platform to replace WordPress/Qservers before December 17, 2026 while minimizing recurring hosting costs (`₦0/mo` infrastructure target).

## Decision
1. **Frontend & Compute:** Next.js 15 (App Router, TypeScript `strict: true`, Tailwind CSS) deployed on **Vercel Hobby** (`₦0/mo`).
2. **Backend, Auth & Storage:** **Supabase Free** project `rccg-mzp` (`pealdguwxukufodoupbp`, Europe region) using `@supabase/ssr` for Admin session cookies.
3. **Email & Notifications:** **Zoho Mail** for parish mailboxes (`admin@`, `info@`, `prayer@rccgmzp.com`) and **Resend** (`send.rccgmzp.com` dedicated subdomain) for pastoral form alerts.
4. **Rate Limiting:** Zero-cost PostgreSQL sliding-window rate limiter (`private.rate_limits` + `public.check_rate_limit` RPC using `RATE_LIMIT_SALT` HMAC-SHA256 IP hashes) instead of Upstash/Redis.

## Consequences
- Zero monthly subscription costs across compute, database, auth, storage, transactional notifications, and rate limiting.
- Keeping Resend on `send.rccgmzp.com` avoids any root `MX` or `SPF` collision with Zoho Mail.
- Requires disciplined storage caps (ADR-0003) to remain comfortably within the 1 GB Supabase Free storage limit.
