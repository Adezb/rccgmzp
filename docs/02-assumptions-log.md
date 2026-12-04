# 02 — Assumptions & Baseline Verification Log

## 1. Verified Live Supabase MCP Baseline (Nov 24, 2026)

| Check | Target | Result |
| :--- | :--- | :--- |
| **`supabase/list_tables`** | `project_id: "pealdguwxukufodoupbp"` (`rccg-mzp`), `schemas: ["public"]` | `{"tables": []}` (0 tables — clean greenfield state) |
| **`supabase/list_migrations`** | `project_id: "pealdguwxukufodoupbp"` (`rccg-mzp`) | `{"migrations": []}` (0 migrations — clean greenfield state) |

---

## 2. Locked-In Domain & Technical Decisions

1. **Supabase Target Project:** `rccg-mzp` (`pealdguwxukufodoupbp`, Europe region) is the sole target database, auth provider, and object storage host.
2. **Exact 11 Parish Departments (Locked):**
   - Choir
   - Youth Ministry
   - Children's Church
   - Prayer Warriors
   - Women Fellowship
   - Men Fellowship
   - Evangelism
   - Technical/Media Team
   - Ushering
   - Workers In Training
   - Welfare Department
3. **Official Bank Accounts (Locked):**
   - Offering, Tithe & Thanksgiving: **Ecobank** — `4432026642` (`RCCG MOUNT ZION PARISH`)
   - Support Zion Basilica Project: **Jubilee-Life Mortgage Bank Plc** — `0001279272` (`RCCG MOUNT ZION PARISH`)
4. **Service Schedule (Locked):**
   - Regular Sundays (2nd – 5th Sundays): 1st Service `7:30 AM – 9:00 AM`, Sunday School `9:00 AM – 9:45 AM`, 2nd Service `9:45 AM – 11:30 AM`.
   - First Sundays (Monthly Thanksgiving): Live online transmission with RCCG Headquarters via **Dove TV** or **YouTube Live**.
   - Midweek: Tuesdays Wisdom Class (`6:30 PM`); Thursdays (2nd – 5th Thursdays) Praise, Power & Pentecost (`6:30 PM`); First Thursday Holy Communion Service with Daddy G.O, Pastor E.A. Adeboye (`6:30 PM`) via **YouTube Live**.
5. **Rate Limiting Architecture (Locked):** Zero-cost PostgreSQL sliding-window RPC (`public.check_rate_limit` + `private.rate_limits` using HMAC-SHA256 hashed IPs via `RATE_LIMIT_SALT`) instead of Upstash/Redis.
6. **PDF Export Architecture (Locked):** Client-side `@react-pdf/renderer` (`pdf(...).toBlob()`) inside `/admin/testimonies` to avoid Next.js 15 serverless bundling constraints on Vercel Hobby.
7. **Storage Bucket Fallback Tolerance (Locked):** Client-side WebP compression targets `<= 400 KB` (`maxWidth: 1600px`), while Supabase image buckets permit `524288` bytes (`512 KB`) and `['image/webp', 'image/jpeg']` so mobile Safari/Android fallbacks succeed cleanly.
8. **Qservers Cancellation Scope (Locked):** Cancel **Starter Pack**, **both Hosting Addons**, and **Comodo PositiveSSL Certificate** prior to **December 17, 2026**; retain ONLY **Domain Renewal + DNS Management**.

---

## 3. Open Confirmations & Pre-Cutover Dependencies

| ID | Item | Owner | Needed By | Fallback / Default Until Confirmed |
| :--- | :--- | :--- | :--- | :--- |
| **OC-01** | Official RCCG Headquarters **Dove TV** & **YouTube Live** external links for First Sunday & First Thursday schedule cards | Parish Media Lead | Phase 2B / 5B | Link to official RCCG / Dove TV public stream destinations or display clear broadcast platform badges until exact channel URLs are confirmed |
| **OC-02** | Initial `super_admin` email address(es) for `admin_profiles` provisioning | Parish Leadership / Technical Director | Phase 1C | Provision initial Super Admin directly in `rccg-mzp` Auth + `admin_profiles` using `admin@rccgmzp.com` or designated pastor email |
| **OC-03** | Qservers cPanel / WordPress (`wp-content/uploads`) & Roundcube/Webmail credentials for media & email backup | Technical Director | Phase 5B (Pre-Cutover) | Placeholder local SVG/WebP assets used during development; real WordPress media swapped in before DNS cutover |
| **OC-04** | Zoho Mail TXT verification & DKIM values + Resend `send.rccgmzp.com` DNS verification | Technical Director | Phase 5B | Console/structured log fallback in local dev when `RESEND_API_KEY` is unset |
