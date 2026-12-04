import { Building2, Landmark } from "lucide-react";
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
  featured?: boolean;
}

export function BankAccountCard({
  purpose,
  bankName,
  accountName,
  accountNumber,
  narrationHint,
  badgeText,
  featured = false,
}: BankAccountCardProps) {
  return (
    <Card
      className={`flex flex-col justify-between space-y-6 ${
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

        <dl className="space-y-3 rounded-xl border border-[#0b1d3a]/12 bg-[#faf9f6] p-4">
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
            <dd className="mt-0.5 font-mono text-3xl font-bold tracking-wider text-[#0b1d3a] tabular-nums">
              {accountNumber}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold tracking-wider text-[#475569] uppercase">
              Suggested Narration
            </dt>
            <dd className="mt-0.5 text-sm text-[#475569]">{narrationHint}</dd>
          </div>
        </dl>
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
