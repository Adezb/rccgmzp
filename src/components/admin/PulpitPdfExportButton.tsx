"use client";

import { FileDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastRegion";
import {
  formatLagosServiceDateLabel,
  formatPulpitPdfFilename,
  type PulpitTestimonyItem,
} from "@/lib/pdf/pulpit-helpers";

interface PulpitPdfExportButtonProps {
  testimonies: PulpitTestimonyItem[];
  label: string;
  variant?: "primary" | "secondary" | "gold" | "ghost" | "danger";
  disabled?: boolean;
  serviceDateLabel?: string;
}

export function PulpitPdfExportButton({
  testimonies,
  label,
  variant = "primary",
  disabled = false,
  serviceDateLabel,
}: PulpitPdfExportButtonProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { showToast } = useToast();

  async function handleDownload() {
    if (disabled || testimonies.length === 0 || isGenerating) {
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);

    try {
      const [{ pdf }, { createPulpitTestimoniesPdfElement }] =
        await Promise.all([
          import("@react-pdf/renderer"),
          import("@/lib/pdf/PulpitTestimoniesDocument"),
        ]);

      const resolvedDateLabel =
        serviceDateLabel ?? formatLagosServiceDateLabel();
      const filename = formatPulpitPdfFilename();

      const blob = await pdf(
        createPulpitTestimoniesPdfElement({
          testimonies,
          serviceDateLabel: resolvedDateLabel,
        })
      ).toBlob();

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 1500);

      showToast({
        tone: "success",
        title: "Pulpit PDF generated",
        description: `Downloaded ${filename} (${testimonies.length} ${
          testimonies.length === 1 ? "testimony" : "testimonies"
        }).`,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not generate the printable PDF.";
      setErrorMessage(message);
      showToast({
        tone: "error",
        title: "PDF export failed",
        description: message,
      });
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="inline-flex flex-col gap-1.5">
      <Button
        type="button"
        variant={variant}
        disabled={disabled || testimonies.length === 0 || isGenerating}
        onClick={handleDownload}
      >
        {isGenerating ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <FileDown className="size-4" aria-hidden="true" />
        )}
        <span>{isGenerating ? "Preparing A4 PDF..." : label}</span>
      </Button>
      {errorMessage ? (
        <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
