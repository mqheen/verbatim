import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The samples route reads these from disk, so make sure they ship with it.
  outputFileTracingIncludes: {
    "/api/samples/*": ["./samples/*.pdf"],
  },
  partialPrefetching: true,
  // Headers for every response. No Content-Security-Policy yet: Next.js needs per-request nonces
  // for one, and a loose policy would give a false sense of safety (see docs/V1_LOG.md, security review).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
