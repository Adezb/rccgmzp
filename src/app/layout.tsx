import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/700.css";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "./globals.css";

import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/ToastRegion";

export const metadata: Metadata = {
  title: {
    default: "RCCG Mount Zion Parish | Gbagada, Lagos",
    template: "%s | RCCG Mount Zion Parish",
  },
  description:
    "Official website of The Redeemed Christian Church of God, Mount Zion Parish (Area 15, Zone 3, LP 44), 45 Yetunde Brown Street, Ifako, Gbagada, Lagos, Nigeria.",
  icons: {
    icon: [{ url: "/images/rccg-site-icon.png", type: "image/png" }],
    shortcut: [{ url: "/images/rccg-site-icon.png", type: "image/png" }],
    apple: [{ url: "/images/rccg-site-icon.png", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
