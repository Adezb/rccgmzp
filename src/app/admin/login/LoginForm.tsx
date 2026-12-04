"use client";

import { useActionState, useState } from "react";
import { loginAdminAction, type LoginActionState } from "./actions";

interface LoginFormProps {
  nextPath?: string;
  initialErrorCode?: string;
}

function getInitialErrorMessage(code: string | undefined): string | null {
  if (code === "unauthorized") {
    return "Your account does not have active parish administrator access.";
  }
  if (code === "config") {
    return "Authentication is awaiting Supabase environment configuration in .env.local.";
  }
  return null;
}

export function LoginForm({ nextPath, initialErrorCode }: LoginFormProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [state, formAction, isPending] = useActionState<LoginActionState, FormData>(
    loginAdminAction,
    {}
  );

  const bannerError = state.error ?? getInitialErrorMessage(initialErrorCode);

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

      {bannerError ? (
        <div
          role="alert"
          className="rounded-lg border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 px-4 py-3 text-sm font-medium text-[#8b1e2d]"
        >
          {bannerError}
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="admin-email" className="text-sm font-semibold text-[#0b1d3a]">
          Email address
        </label>
        <input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="username"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          required
          className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a] placeholder:text-[#64748b]"
          placeholder="admin@rccgmzp.com"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="admin-password" className="text-sm font-semibold text-[#0b1d3a]">
            Password
          </label>
          <button
            type="button"
            aria-pressed={showPassword}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-describedby="toggle-password-note"
            onClick={() => setShowPassword((prev) => !prev)}
            className="inline-flex min-h-9 min-w-12 items-center justify-center rounded-md border border-[#475569]/40 bg-[#faf9f6] px-2.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#e2e8f0]/60"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
          <span id="toggle-password-note" className="sr-only">
            Warning: this will display your password on the screen.
          </span>
        </div>

        <input
          id="admin-password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          enterKeyHint="done"
          required
          className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#0b1d3a] px-5 py-3 text-base font-semibold text-white transition hover:bg-[#16325c] disabled:cursor-not-allowed disabled:opacity-70"
      >
        {isPending ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
