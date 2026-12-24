import Link from "next/link";
import type { ReactNode } from "react";
import { requireActiveAdmin } from "@/lib/auth/admin";

const ADMIN_LINKS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/sermons", label: "Sermons" },
  { href: "/admin/hymns", label: "Hymns" },
  { href: "/admin/presenter", label: "Live Presenter" },
  { href: "/admin/events", label: "Events" },
  { href: "/admin/gallery", label: "Gallery" },
  { href: "/admin/testimonies", label: "Testimonies" },
  { href: "/admin/inbox", label: "Inbox" },
  { href: "/admin/first-timers", label: "First-Timers" },
  { href: "/admin/notifications", label: "Notifications" },
] as const;

export default async function AdminDashboardLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const admin = await requireActiveAdmin();
  const roleLabel = admin.role === "super_admin" ? "Super Admin" : "Editor";

  return (
    <div className="min-h-dvh bg-[#faf9f6] text-[#0b1d3a]">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[#0b1d3a] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-[#0b1d3a]/15 bg-[#0b1d3a] text-white">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/admin" className="text-base font-bold tracking-tight text-white">
              RCCG Mount Zion Parish — Admin
            </Link>
            <span className="rounded-full border border-[#c59b27]/60 bg-[#c59b27]/15 px-2.5 py-0.5 text-xs font-semibold text-[#f5df96]">
              {roleLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span className="text-white/85">{admin.full_name}</span>
            <Link
              href="/"
              className="inline-flex min-h-9 items-center rounded-md border border-white/25 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              Public Site
            </Link>
            <form action="/api/admin/logout" method="POST">
              <button
                type="submit"
                className="inline-flex min-h-9 items-center rounded-md bg-[#8b1e2d] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#a32638]"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>

        <nav aria-label="Admin" className="border-t border-white/10 bg-[#16325c]">
          <ul className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-2 px-6 py-2">
            {ADMIN_LINKS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="inline-flex min-h-10 items-center rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:bg-white/10 hover:text-white"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main id="admin-main" tabIndex={-1} className="mx-auto max-w-[1400px] px-6 py-8">
        {children}
      </main>
    </div>
  );
}
