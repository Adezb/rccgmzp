import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { HymnalBackgroundSync } from "@/components/pwa/HymnalBackgroundSync";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";

export default function PublicLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <MotionProvider>
      <div className="flex min-h-dvh flex-col">
        <SiteHeader />
        <main id="main-content" tabIndex={-1} className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <HymnalBackgroundSync />
        <PwaInstallPrompt />
      </div>
    </MotionProvider>
  );
}
