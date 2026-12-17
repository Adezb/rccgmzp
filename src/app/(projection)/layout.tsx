import "@fontsource/plus-jakarta-sans/800.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Sanctuary Live Projection | RCCG Mount Zion Parish",
  robots: { index: false, follow: false },
};

export default function ProjectionLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return children;
}
