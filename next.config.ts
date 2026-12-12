import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.dirname(fileURLToPath(import.meta.url));

// Next.js dev tooling needs 'unsafe-eval'; production stays tighter.
const scriptSrc =
  process.env.NODE_ENV === "development"
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : "script-src 'self' 'unsafe-inline'";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  scriptSrc,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://i.ibb.co https://ibb.co https://imgbb.com https://www.imgbb.com https://parlamentum.org https://www.parlamentum.org https://i.hizliresim.com",
  "connect-src 'self'",
  "upgrade-insecure-requests",
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Local preview may hit 127.0.0.1 while Next treats the host as localhost.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Keep this app's tracing inside newfoundland-empire, not the parent monorepo.
  outputFileTracingRoot: appDir,
  // Ensure cached Parlamentum JSON + citizen SQL migrations ship with the API bundle.
  outputFileTracingIncludes: {
    "/api/**/*": [
      "./server/data/**/*.json",
      "./server/**/*.mjs",
      "./migrations/**/*.sql",
    ],
    "/*": ["./server/data/**/*.json", "./migrations/**/*.sql"],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
