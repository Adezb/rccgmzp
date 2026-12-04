import { Mail, MapPin, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const FOOTER_LINKS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About Us" },
  { href: "/departments", label: "Departments" },
  { href: "/sermons", label: "Sermons" },
  { href: "/events", label: "Events" },
  { href: "/testimonies", label: "Testimonies" },
  { href: "/give", label: "Online Giving" },
  { href: "/prayer-request", label: "Prayer Request" },
  { href: "/contact", label: "Contact" },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t-4 border-[#c59b27] bg-[#0b1d3a] text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-3">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-2 ring-[#c59b27]/75">
              <Image
                src="/images/rccg-site-icon.png"
                alt=""
                width={300}
                height={300}
                className="size-full rounded-full object-contain"
              />
            </span>
            <div>
              <p className="text-xs font-bold tracking-[0.16em] text-[#f3e4b2] uppercase">
                Area 15 · Zone 3 · LP 44
              </p>
              <h2 className="mt-0.5 font-display text-2xl font-bold text-white">
                RCCG Mount Zion Parish
              </h2>
            </div>
          </div>

          <p className="flex items-start gap-2.5 text-sm leading-relaxed text-white/85">
            <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#f3e4b2]" />
            <span>45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria</span>
          </p>

          <ul className="space-y-2 text-sm text-white/85">
            <li className="flex items-center gap-2.5">
              <Mail aria-hidden="true" className="size-4 shrink-0 text-[#f3e4b2]" />
              <a
                href="mailto:info@rccgmzp.com"
                className="underline decoration-white/40 underline-offset-4 hover:text-[#f3e4b2]"
              >
                info@rccgmzp.com
              </a>
            </li>
            <li className="flex items-center gap-2.5">
              <Mail aria-hidden="true" className="size-4 shrink-0 text-[#f3e4b2]" />
              <a
                href="mailto:prayer@rccgmzp.com"
                className="underline decoration-white/40 underline-offset-4 hover:text-[#f3e4b2]"
              >
                prayer@rccgmzp.com
              </a>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="font-display text-xl font-bold text-white">Parish Links</h2>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {FOOTER_LINKS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="inline-flex min-h-8 items-center text-white/85 hover:text-[#f3e4b2] hover:underline underline-offset-4"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <h2 className="font-display text-xl font-bold text-white">
            Worship Schedule
          </h2>
          <ul className="space-y-2 text-sm text-white/85">
            <li>
              <span className="font-semibold text-[#f3e4b2]">Regular Sundays:</span>{" "}
              7:30 AM &amp; 9:45 AM (Sunday School 9:00 AM)
            </li>
            <li>
              <span className="font-semibold text-[#f3e4b2]">First Sundays:</span>{" "}
              Monthly Thanksgiving via Dove TV / YouTube Live
            </li>
            <li>
              <span className="font-semibold text-[#f3e4b2]">Tuesdays:</span>{" "}
              Wisdom Class · 6:30 PM
            </li>
            <li>
              <span className="font-semibold text-[#f3e4b2]">Thursdays:</span>{" "}
              PPP 6:30 PM (1st Thu: Holy Communion via YouTube Live)
            </li>
          </ul>

          <div className="pt-2">
            <Link
              href="/admin/login"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/25 px-3.5 py-2 text-xs font-semibold text-white/90 hover:bg-white/10 hover:text-white"
            >
              <ShieldCheck aria-hidden="true" className="size-4 text-[#f3e4b2]" />
              <span>Admin Portal</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-white/15 bg-[#071429]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-center text-xs text-white/80 sm:flex-row sm:px-6 sm:text-start">
          <p>© 2026 RCCG Mount Zion Parish | Powered by Cek Top Ventures Ltd.</p>
          <p className="text-[#f3e4b2]/90">Obadiah 1:17</p>
        </div>
      </div>
    </footer>
  );
}
