import { Building2, Landmark } from "lucide-react";
import Image from "next/image";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";

interface BankAccountCardProps {
  purpose: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  narrationHint: string;
  badgeText: string;
  logoSrc: string;
  logoAlt: string;
  logoWidth: number;
  logoHeight: number;
  featured?: boolean;
}

export function BankAccountCard({
  purpose,
  bankName,
  accountName,
  accountNumber,
  narrationHint,
  badgeText,
  logoSrc,
  logoAlt,
  logoWidth,
  logoHeight,
  featured = false,
}: BankAccountCardProps) {
  return (
    <Card
      className={`flex h-full flex-col justify-between space-y-6 transition-shadow duration-300 hover:shadow-md ${
        featured ? "border-[#9a7209]/50 ring-1 ring-[#c59b27]/25" : ""
      }`}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Badge
            tone={featured ? "gold" : "navy"}
            icon={
              featured ? (
                <Building2 className="size-3.5" />
              ) : (
                <Landmark className="size-3.5" />
              )
            }
          >
            {badgeText}
          </Badge>
        </div>

        <div>
          <h2 className="font-display text-3xl font-bold text-[#0b1d3a]">
            {purpose}
          </h2>
          <p className="mt-1 text-base font-semibold text-[#16325c]">
            {bankName}
          </p>
        </div>

        <div className="rounded-xl border border-[#0b1d3a]/12 bg-[#faf9f6] p-4">
          <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
            <dl className="min-w-0 space-y-3">
              <div>
                <dt className="text-xs font-bold tracking-wider text-[#475569] uppercase">
                  Account Name
                </dt>
                <dd className="mt-0.5 text-sm font-bold text-[#0b1d3a]">
                  {accountName}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold tracking-wider text-[#475569] uppercase">
                  Account Number
                </dt>
                <dd className="mt-0.5 font-mono text-3xl font-bold tracking-wider whitespace-nowrap text-[#0b1d3a] tabular-nums">
                  {accountNumber}
                </dd>
              </div>
            </dl>

            <div className="shrink-0">
              <div className="flex h-16 w-40 items-center justify-center rounded-xl border border-slate-200/80 bg-white px-3 py-2 shadow-2xs sm:h-[72px] sm:w-44">
                <Image
                  src={logoSrc}
                  alt={logoAlt}
                  width={logoWidth}
                  height={logoHeight}
                  sizes="(max-width: 639px) 160px, 176px"
                  loading="eager"
                  unoptimized
                  className="h-auto max-h-full w-auto max-w-full object-contain"
                />
              </div>
            </div>
          </div>

          <dl className="mt-4 border-t border-[#0b1d3a]/10 pt-3">
            <dt className="text-xs font-bold tracking-wider text-[#475569] uppercase">
              Suggested Narration
            </dt>
            <dd className="mt-0.5 text-sm text-[#475569]">{narrationHint}</dd>
          </dl>
        </div>
      </div>

      <div className="pt-1">
        <CopyButton
          value={accountNumber}
          label="Copy Account Number"
          accessibleName={`Copy Account Number for ${bankName} (${purpose})`}
          toastMessage={`${bankName} account number copied`}
        />
      </div>
    </Card>
  );
}
