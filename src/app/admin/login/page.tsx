import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Parish Admin Sign In",
  robots: {
    index: false,
    follow: false,
  },
};

interface AdminLoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function AdminLoginPage({ searchParams }: AdminLoginPageProps) {
  const params = await searchParams;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-[#0b1d3a]/15 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold tracking-wider text-[#9a7209] uppercase">
          RCCG Mount Zion Parish
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0b1d3a]">
          Parish Admin Sign In
        </h1>
        <p className="mt-2 text-sm text-[#475569]">
          Sign in with your authorized parish administrator credentials.
        </p>

        <div className="mt-6">
          <LoginForm nextPath={params.next} initialErrorCode={params.error} />
        </div>

        <div className="mt-6 border-t border-[#0b1d3a]/10 pt-5 text-center">
          <Link
            href="/"
            className="inline-flex min-h-10 items-center text-sm font-medium text-[#16325c] underline underline-offset-4 hover:text-[#0b1d3a]"
          >
            Return to Parish Home
          </Link>
        </div>
      </div>
    </main>
  );
}
