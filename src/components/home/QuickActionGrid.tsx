import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  HeartHandshake,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";

const QUICK_ACTIONS = [
  {
    href: "/prayer-request",
    title: "Prayer Request",
    description:
      "Submit confidential prayer petitions directly to our parish pastoral team.",
    cta: "Send a prayer request",
    icon: HeartHandshake,
  },
  {
    href: "/testimonies",
    title: "Share Testimony",
    description:
      "Testify of God's faithfulness for Sunday service or online encouragement.",
    cta: "Share your testimony",
    icon: Sparkles,
  },
  {
    href: "/sermons",
    title: "Latest Sermons",
    description:
      "Read weekly devotionals, watch messages, or download sermon MP3 audio.",
    cta: "Browse sermons",
    icon: BookOpen,
  },
  {
    href: "/events",
    title: "Upcoming Events",
    description:
      "Stay informed on parish conferences, special services, and fellowship programs.",
    cta: "View upcoming events",
    icon: CalendarDays,
  },
] as const;

export function QuickActionGrid() {
  return (
    <section
      aria-labelledby="quick-actions-heading"
      className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16"
    >
      <h2 id="quick-actions-heading" className="visually-hidden">
        Parish Quick Actions
      </h2>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {QUICK_ACTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <Card
              key={item.href}
              className="flex flex-col justify-between transition-colors hover:border-[#9a7209]/60"
            >
              <div>
                <div className="inline-flex size-11 items-center justify-center rounded-xl bg-[#0b1d3a] text-[#f3e4b2]">
                  <Icon aria-hidden="true" className="size-5" />
                </div>
                <h3 className="mt-4 font-display text-2xl font-bold text-[#0b1d3a]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                  {item.description}
                </p>
              </div>

              <div className="mt-5 pt-2">
                <Link
                  href={item.href}
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-[#16325c] underline decoration-[#9a7209]/60 underline-offset-4 hover:text-[#0b1d3a]"
                >
                  <span>{item.cta}</span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
