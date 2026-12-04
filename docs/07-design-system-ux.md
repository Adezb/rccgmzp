# 07 — Design System, Ecclesiastical UX & Modern Web Guidance Spec

## 1. Visual Identity & Color System

An authoritative, reverent ecclesiastical palette pairing deep sanctuary navy with warm alabaster surfaces, burnished gold accents, and restrained crimson highlights:

| Token Role | Hex | Usage | Contrast Guarantee |
| :--- | :--- | :--- | :--- |
| `--color-navy-950` | `#0B1D3A` | Primary brand dark, headers, hero overlays, primary ink | `>= 14:1` on alabaster |
| `--color-navy-800` | `#16325C` | Secondary headings, interactive dark surfaces | `>= 10:1` on alabaster |
| `--color-alabaster` | `#FAF9F6` | Page background canvas | Base light surface |
| `--color-surface` | `#FFFFFF` | Cards, form containers, elevated panels | Clean separation with `>= 3:1` border tokens |
| `--color-gold-600` | `#9A7209` / `#C59B27` | Warm gold accents, borders, badges (`#9A7209` for text/icons on light; `#C59B27` on `#0B1D3A` dark) | `>= 4.5:1` / `>= 3:1` verified |
| `--color-crimson-700` | `#8B1E2D` | Reverent crimson secondary accent, error/alert states | `>= 6.5:1` on light |
| `--color-ink-muted` | `#475569` | Secondary labels & timestamps | `>= 7:1` on alabaster |

- **Color Rules (`modern-web-guidance/color`):**
  - Never communicate state (active carousel dot, validation errors, current nav page) by color alone—pair with shape, width, icons, or text.
  - Use `color-mix(in oklab, ...)` rather than `in oklch` when generating neutral tints/shades.
  - Define `@media (forced-colors: active)` fallbacks (`Canvas`, `CanvasText`, `Highlight`, `LinkText`) for borders, active states, and focus rings.

---

## 2. Typography & Fluid Layout

- **Fonts (`next/font/google`):**
  - Display / Headings: **Cormorant Garamond** (or **Playfair Display**) — stately liturgical serif.
  - Body / UI: **Plus Jakarta Sans** (or **Inter**) — legible humanist sans-serif.
- **Typographic Rules (`modern-web-guidance/typography`, `responsive-design`):**
  - Use `rem` (never `px` for font sizes) and unitless `line-height` (`1.5` body, `1.15–1.25` headings).
  - Fluid `clamp()` headings keeping `max <= 2.5 * min` (e.g., `clamp(1.85rem, 1.2rem + 2.5vw, 3.5rem)`) so 200% browser zoom works cleanly (WCAG 1.4.4).
  - Apply `text-wrap: balance` to headings/table headers and `text-wrap: pretty` to long-form paragraphs; cap devotional reading width at `max-width: 60ch`.
  - Use `dvh`/`dvw` for viewport sizing, `@container` queries on card grids (departments, sermons, events), and `aspect-ratio` on all image/video slots to prevent CLS.

---

## 3. Modern Web Guidance Component Blueprint & Fallbacks

| Component | Modern Platform Pattern | Required Accessibility & Fallback Rules |
| :--- | :--- | :--- |
| **Site Navbar & Mobile Drawer** | Single `<nav aria-label="Primary">` with `aria-current="page"` + mobile modal `<dialog>` swipe drawer | Skip link (`<a href="#main-content" class="visually-hidden">`); drawer uses `100svh`, CSS scroll-snap (`scroll-snap-type: x mandatory`), `IntersectionObserver` state sync, `@supports (animation-timeline: scroll())` backdrop fade + JS `scroll` fallback, and `requestAnimationFrame` jump-scroll fallback where `scroll-initial-target` is unsupported. |
| **Home Hero Carousel** | Native horizontal CSS scroll-snap (`overscroll-behavior-x: contain`) | `role="region"` + `aria-roledescription="carousel"`; each slide `role="group"` + `aria-roledescription="slide"` + `aria-label="1 of 2"`; Slide 1 LCP image uses `fetchpriority="high"` (never `loading="lazy"`); Slide 2 uses `fetchpriority="low"` + `loading="lazy"`; polite `aria-live` status updates on `scrollend` (with debounced `scroll` fallback); non-color active marker indicator. |
| **Lightbox & Confirmation Modals** | Native `<dialog>` via `showModal()` | Zero redundant `role="dialog"` or manual focus traps; `overscroll-behavior: contain` on both `dialog:modal` and `dialog::backdrop` (never `overflow: hidden` on `body`); `closedby="any"` with pointerdown/pointerup outside-bounds fallback. |
| **Giving Account CopyButton & Toasts** | Async Clipboard API (`navigator.clipboard.writeText`) + `popover="manual"` toast region | `role="status"` bubble placed **outside** `<button>` (toggled via `opacity`, not `display: none`); icon swap (copy → check); VoiceOver repeated-message `\u00A0` dedupe; toast container pauses auto-dismiss while focused. |
| **Public & Admin Forms** | `<search>` for filters; `<fieldset>`/`<legend>` for testimony consents; `:user-invalid` + `blur`/`submit` validation | Explicit `<label for>`; `font-size: max(1rem, 1em)` and `min-height: 48px` (`52px` on `pointer: coarse`); `autocomplete`, `inputmode`, `enterkeyhint`; honeypot `website_hp` hidden with `.visually-hidden`, `tabindex="-1"`, and `aria-hidden="true"`. |
| **Focus & Reduced Motion** | `:focus-visible` (`outline: 3px solid ...; outline-offset: 3px`) | Wrap smooth scrolling and transitions in `@media (prefers-reduced-motion: no-preference)`. |

**Browser Support Policy:** Features classified as *Baseline Widely Available* ship directly; *Newly Available* or *Limited Availability* features (e.g., `scrollend`, `animation-timeline: scroll()`, `scroll-initial-target`, `closedby`, `popover`) include the progressive fallbacks listed above.
