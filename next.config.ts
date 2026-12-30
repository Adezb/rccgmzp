import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

const scriptSrcDirective = isDev
  ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://cdn.onesignal.com https://onesignal.com"
  : "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.onesignal.com https://onesignal.com";

const contentSecurityPolicy = [
  "default-src 'self'",
  scriptSrcDirective,
  "style-src 'self' 'unsafe-inline' https://cdn.onesignal.com",
  "img-src 'self' data: blob: https://pealdguwxukufodoupbp.supabase.co https://i.ytimg.com https://cdn.onesignal.com https://onesignal.com",
  "media-src 'self' blob: https://pealdguwxukufodoupbp.supabase.co",
  "connect-src 'self' blob: data: https://pealdguwxukufodoupbp.supabase.co wss://pealdguwxukufodoupbp.supabase.co https://api.onesignal.com https://onesignal.com https://cdn.onesignal.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://www.google.com https://maps.google.com",
  "worker-src 'self' blob: https://cdn.onesignal.com",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    qualities: [75, 85, 90],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "pealdguwxukufodoupbp.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
      {
        source: "/push/onesignal/OneSignalSDKWorker.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/push/onesignal/",
          },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=(), focus-without-user-activation=()",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
