import type { NextConfig } from 'next';

// Local development only: on Vercel the root vercel.json sends /api and /media to the api service before
// requests reach this app (bound URLs are not available at build time, when these rewrites are compiled).
const API = process.env.API_INTERNAL_URL ?? process.env.API_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@sahyadri/ui', '@sahyadri/shared'],
  output: 'standalone',
  outputFileTracingRoot: require('node:path').join(__dirname, '../../'),
  compress: true,
  // next/image is not used: the image optimizer (/_next/image) is switched off so it cannot be fed untrusted images
  // (Next.js advisory GHSA-2464-fhr4-w9xw; also stops anyone using this server as a free image resizer).
  images: { unoptimized: true },
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [
        { source: '/api/v1/:path*', destination: `${API}/api/v1/:path*` },
        { source: '/media/:path*', destination: `${API}/media/:path*` },
      ],
      // Browser previews of the phone apps (presentation site): every screen address opens the app's page.
      fallback: ['customer', 'delivery'].flatMap((app) => [
        { source: `/apps/${app}`, destination: `/apps/${app}/index.html` },
        { source: `/apps/${app}/:path*`, destination: `/apps/${app}/index.html` },
      ]),
    };
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // A baseline policy that cannot break the page (scripts and styles are not restricted yet): no plug-ins,
          // no <base> hijacking, and no framing by other sites.
          { key: 'Content-Security-Policy', value: "object-src 'none'; base-uri 'self'; frame-ancestors 'self'" },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
      { source: '/media/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // Hero frames are requested with ?v=FRAMES_V (components/nacre-hero.tsx): a new set gets a new URL.
      { source: '/nacre/:dir(film|film-wide|pearl)/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ];
  },
};

export default config;
