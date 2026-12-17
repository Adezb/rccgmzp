"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";

export function OfflineRetryButton() {
  return (
    <Button
      variant="secondary"
      size="lg"
      onClick={() => {
        if (typeof window !== "undefined") {
          window.location.reload();
        }
      }}
    >
      <RefreshCw aria-hidden="true" className="size-4" />
      <span>Try Reconnecting</span>
    </Button>
  );
}
