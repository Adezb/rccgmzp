# 03 — System Architecture (C4 Diagrams)

## 1. Level 1 — System Context

```mermaid
flowchart TD
    Visitor["Congregants & Visitors (Public Browser)"]
    Admin["Parish Admins & Pastors (Authenticated)"]
    WebApp["RCCG MZP Web Platform (Next.js 15 on Vercel Hobby)"]
    Supabase["Supabase rccg-mzp (Postgres, Auth, Storage, RPCs)"]
    Resend["Resend API (send.rccgmzp.com)"]
    Zoho["Zoho Mail (admin@, info@, prayer@rccgmzp.com)"]
    OneSignal["OneSignal Web Push (api.onesignal.com / cdn.onesignal.com)"]
    ExtMedia["External Embeds (YouTube NoCookie & Google Maps)"]

    Visitor -->|"HTTPS Browse & Submit Forms"| WebApp
    Admin -->|"HTTPS Admin CMS & Client Pulpit PDF"| WebApp
    WebApp -->|"SSR Queries, Anon Inserts, RPCs"| Supabase
    WebApp -->|"Transactional Notifications"| Resend
    WebApp -->|"Server REST Push & Scoped /push/onesignal/ SW"| OneSignal
    OneSignal -->|"Web Push Alerts"| Visitor
    Resend -->|"Delivers Notifications"| Zoho
    Visitor -.->|"Embedded Media & Map"| ExtMedia
```

---

## 2. Level 2 — Container Architecture

```mermaid
flowchart LR
    subgraph Browser["Client Browser (360px - 1440px+)"]
        PublicUI["Public Pages (RSC + Client Controls + OneSignalProvider)"]
        AdminUI["Admin CMS (WebP Compressor + Client PDF Blob)"]
        RootSW["Root SW (/sw.js, scope /) — Excludes /admin, /api, /project, /push/*"]
        PushSW["Push SW (/push/onesignal/OneSignalSDKWorker.js, scope /push/onesignal/)"]
    end

    subgraph Vercel["Vercel Hobby (Next.js 15 App Router)"]
        Middleware["Auth Middleware (Session & Admin Check)"]
        RSC["Server Components (Public & Admin Views)"]
        Actions["Server Actions (Zod + Honeypot + RPC Rate Limit)"]
        Health["GET /api/health & POST /api/admin/logout"]
    end

    subgraph SupabaseProj["Supabase rccg-mzp (pealdguwxukufodoupbp)"]
        Auth["Supabase Auth (SSR Cookies)"]
        DB["Postgres 15+ (10 Public Tables + private.rate_limits)"]
        RPCs["SECURITY DEFINER RPCs (get_public_testimonies, check_rate_limit)"]
        Storage["Storage Buckets (512 KB WebP/JPEG, 25 MB MP3)"]
    end

    PublicUI -->|"HTTPS"| RSC
    PublicUI -->|"Form POST"| Actions
    AdminUI -->|"HTTPS"| Middleware
    AdminUI -->|"Direct Auth Image/MP3 Upload"| Storage
    AdminUI -->|"pdf().toBlob() Local Download"| AdminUI
    Middleware -->|"Validate Session + admin_profiles"| Auth
    RSC -->|"Anon / Auth Queries"| DB
    RSC -->|"Anon Public Testimonies"| RPCs
    Actions -->|"Service Role Rate Limit Check"| RPCs
    Actions -->|"Anon Plain .insert() / Admin CRUD"| DB
```

---

## 3. Level 3 — Key Security & Workflow Sequences

### 3.1 Public Testimony Submission & Masked Feed Read
```mermaid
sequenceDiagram
    actor User as Public Visitor
    participant Action as Next.js Server Action
    participant RPC as Supabase RPCs
    participant DB as Postgres public.testimonies

    User->>Action: Submit Testimony (website_hp empty)
    Action->>Action: Validate via Zod + HMAC-SHA256 IP Hash
    Action->>RPC: service_role call check_rate_limit()
    RPC-->>Action: true (within limit)
    Action->>DB: anon .insert(payload) [NO .select()]
    DB-->>Action: 201 Created (status='pending')
    Action-->>User: Friendly confirmation status

    Note over User,DB: Later, Public Visitor views /testimonies
    User->>RPC: anon call get_public_testimonies(50, 0)
    RPC-->>User: Only approved + consent_publish_online=true rows (display_name masked, zero email/phone)
```

### 3.2 Admin Client-Side Pulpit PDF Export & Batch Mark Read
```mermaid
sequenceDiagram
    actor Pastor as Admin / Pastor
    participant AdminPage as /admin/testimonies (Client)
    participant PDF as @react-pdf/renderer
    participant Action as Server Action
    participant DB as Postgres public.testimonies

    Pastor->>AdminPage: Filter unread service-consented OR select checkboxes
    Pastor->>AdminPage: Click "Download Printable PDF"
    AdminPage->>PDF: pdf(<PulpitTestimoniesDocument />).toBlob()
    PDF-->>AdminPage: A4 Large-Print PDF Blob
    AdminPage-->>Pastor: Browser downloads rccg-mzp-pulpit-testimonies-YYYY-MM-DD.pdf
    Pastor->>Action: Click "Mark Read in Service"
    Action->>DB: authenticated UPDATE is_read_in_service = true
    DB-->>AdminPage: Updated count & refreshed queue
```
