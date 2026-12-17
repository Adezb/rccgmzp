import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RCCG Mount Zion Parish",
    short_name: "RCCG MZP",
    description:
      "Offline RCCG Hymnal, sermons, parish events, online giving, and worship resources for RCCG Mount Zion Parish, Gbagada, Lagos.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    theme_color: "#0b1d3a",
    background_color: "#0b1d3a",
    categories: ["lifestyle", "religion", "books"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Offline Hymnal",
        short_name: "Hymns",
        description: "Open bilingual English and Yoruba RCCG hymns offline",
        url: "/hymns",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Give Online",
        short_name: "Give",
        description: "View parish bank accounts for tithes and offerings",
        url: "/give",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
