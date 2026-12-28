/** @type {import('next').NextConfig} */
const PDF_PREVIEW_FILES = [
  './node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs',
  './node_modules/pdfjs-dist/standard_fonts/**',
];

const nextConfig = {
  // Do not advertise the framework (OWASP 2026-12-25, L7).
  poweredByHeader: false,

  // Fix Turbopack workspace root detection
  turbopack: {
    root: __dirname,
  },

  // Files read with fs at runtime are not traced into the serverless bundle
  // automatically. Activity uploads (server action on /painel pages) need
  // the watermark logo and the footer font.
  outputFileTracingIncludes: {
    '/painel/**': [
      './public/images/logo-trimmed.png',
      './assets/fonts/Inter-Medium.ttf',
    ],
    // Release notes shown in Administração > Novidades are read with fs.
    '/api/admin/releases': ['./docs/releases/**'],
    // PDF previews (lib/files/preview.ts): pdf.js loads its worker and the
    // standard fonts at runtime, so both must be listed for every route that
    // renders one.
    '/api/activities/*/preview': PDF_PREVIEW_FILES,
    '/api/public-preview/*': PDF_PREVIEW_FILES,
    // Per-post social cards generated with next/og (Satori).
    '/blog/*/og': ['./assets/fonts/Inter-Medium.ttf'],
  },

  // Native / large server-only packages used by the library previews
  // (lib/files/preview.ts): loaded from node_modules, not bundled.
  serverExternalPackages: [
    'pdfjs-dist',
    '@napi-rs/canvas',
    // Turbopack dev bundled it under /ROOT/node_modules, where Sentry's
    // runtime import can't find it ("Channel-based integrations will not
    // record spans"). Load it from node_modules instead.
    '@sentry/server-runtime-injection',
  ],

  // Performance optimizations
  experimental: {
    optimizePackageImports: ['lucide-react', '@radix-ui/react-icons'],
    // Activity uploads go through a server action (default limit 1 MB).
    // Vercel caps request bodies at 4.5 MB, so this is the real ceiling.
    serverActions: { bodySizeLimit: '4mb' },
  },

  // Image optimization
  images: {
    formats: ['image/webp', 'image/avif'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60,
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },

  // Bundle optimization
  webpack: (config, { dev, isServer }) => {
    if (!dev && !isServer) {
      // Split chunks for better caching
      config.optimization.splitChunks = {
        chunks: 'all',
        cacheGroups: {
          // The admin text editor (Tiptap/ProseMirror) is imported lazily.
          // Without this group the `vendor` rule below would pull it into the
          // chunk every page loads, public pages included.
          editor: {
            test: /[\\/]node_modules[\\/](@tiptap|prosemirror-[^\\/]+|orderedmap|rope-sequence|w3c-keyname|linkifyjs)[\\/]/,
            name: 'editor',
            chunks: 'async',
            priority: 20,
            enforce: true,
          },
          vendor: {
            test: /[\\/]node_modules[\\/]/,
            name: 'vendors',
            chunks: 'all',
          },
          framer: {
            test: /[\\/]node_modules[\\/]framer-motion[\\/]/,
            name: 'framer-motion',
            chunks: 'all',
          },
          clerk: {
            test: /[\\/]node_modules[\\/]@clerk[\\/]/,
            name: 'clerk',
            chunks: 'all',
          },
        },
      };
    }
    return config;
  },

  // Compression
  compress: true,

  // Old URLs. The signed-in area moved from /dashboard (English) to
  // /painel; query strings are kept (Stripe returns, emails already sent).
  // Specific renames first, then the catch-all.
  async redirects() {
    return [
      {
        source: '/dashboard/games',
        destination: '/painel/biblioteca',
        permanent: true,
      },
      {
        source: '/dashboard/onboarding',
        destination: '/painel/boas-vindas',
        permanent: true,
      },
      {
        source: '/dashboard/subscribe',
        destination: '/painel/assinar',
        permanent: true,
      },
      { source: '/dashboard', destination: '/painel', permanent: true },
      // Auth pages in Portuguese. :path* keeps sub-pages, and the query
      // (Clerk's email-link token on /sign-up/verificar) is kept too.
      { source: '/sign-in', destination: '/entrar', permanent: true },
      {
        source: '/sign-in/:path*',
        destination: '/entrar/:path*',
        permanent: true,
      },
      { source: '/sign-up', destination: '/cadastro', permanent: true },
      {
        source: '/sign-up/:path*',
        destination: '/cadastro/:path*',
        permanent: true,
      },
      {
        source: '/dashboard/:path*',
        destination: '/painel/:path*',
        permanent: true,
      },
      // Blog post merged into exercicios-fonemas-criancas (same search topic).
      {
        source: '/blog/exercicios-fonemas-criancas-desenvolvimento-fala',
        destination: '/blog/exercicios-fonemas-criancas',
        permanent: true,
      },
      // Misspelled URLs that got Google impressions and clicks (Search
      // Console, Dec 2026). Send them to the real posts.
      ...[
        'exercicios-de-fonema-r-para-fazem-em-casa',
        'exercicios-de-fonema-r-para-fazendo-em-casa',
        'exercicios-de-fonema-r-para-faz-em-casa',
        'exercicios-de-fonema-r-para-fazert-em-casa',
        'exercicios-de-fonema-r-para-fazer-in-casa',
        'exercicios-de-fonema-r-para-fazer-en-casa',
        'exercicios-de-fono-r-para-fazer-em-casa',
      ].map((slug) => ({
        source: `/blog/${slug}`,
        destination: '/blog/exercicios-de-fonema-r-para-fazer-em-casa',
        permanent: true,
      })),
      {
        source: '/blog/quando-procurar-fonoaudiologo',
        destination: '/blog/quando-procurar-um-fonoaudiologo-para-meu-filho',
        permanent: true,
      },
      // One sitemap lists every page; the old extra ones point to it.
      {
        source: '/sitemap-index.xml',
        destination: '/sitemap.xml',
        permanent: true,
      },
      {
        source: '/sitemap-resources.xml',
        destination: '/sitemap.xml',
        permanent: true,
      },
      // Public profiles live at /@usuario (like Instagram); the internal
      // route is /fono/[slug]. Old or typed /fono/ links go to the @ URL.
      {
        source: '/fono/:handle',
        destination: '/@:handle',
        permanent: true,
      },
    ];
  },

  // /@usuario is served by app/fono/[slug] (folders starting with @ are
  // parallel-route slots in the App Router, so the page can't live there).
  async rewrites() {
    return {
      // "Recursos Grátis" is switched off: its URLs resolve to a path with no
      // page, so they answer with a real 404. To bring it back, remove these
      // two rules and restore the footer link and the sitemap entries.
      beforeFiles: ['/recursos-gratuitos', '/recursos-gratuitos/:path*'].map(
        (source) => ({ source, destination: '/pagina-desativada' })
      ),
      afterFiles: [{ source: '/@:handle', destination: '/fono/:handle' }],
    };
  },

  // Headers for performance
  async headers() {
    // UAT and preview deployments (e.g. uat.almanaquedafala.com.br) must not
    // be indexed: they duplicate the real site. Vercel only adds this header
    // to *.vercel.app URLs, not to custom domains, so set it here.
    const noindexNonProduction =
      process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production'
        ? [
            {
              source: '/(.*)',
              headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
            },
          ]
        : [];

    return [
      ...noindexNonProduction,
      {
        source: '/(.*)',
        headers: [
          // Content-Security-Policy is set per request (with a nonce) in
          // middleware.ts; see lib/security/csp.ts.
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
          {
            key: 'Permissions-Policy',
            value:
              'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
        ],
      },
      {
        // The panel shows the owner's own preview in a frame of the same site
        // (later rules override the DENY above for this path only).
        source: '/previa/perfil',
        headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }],
      },
      {
        source: '/previa/clinica/:id',
        headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }],
      },
      {
        source: '/previa/kit/:id',
        headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }],
      },
      {
        // Every API except the two public image routes, which serve the same
        // watermarked thumbnail to everyone and set their own public cache
        // (app/api/free-preview, app/api/public-preview).
        source: '/api/:path((?!free-preview/|public-preview/).*)',
        headers: [
          {
            key: 'Cache-Control',
            // API responses depend on the signed-in user (plan, signed S3
            // URLs, CSRF token): never let a browser or CDN share them.
            value: 'private, no-store',
          },
        ],
      },
      {
        source: '/:path*\\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },
};

const { withSentryConfig } = require('@sentry/nextjs/config');

// Sentry: server, edge and (consent-gated) browser error reporting.
// No tunnel route, no replay. The browser posts to the EU ingest host (see CSP).
// Source maps upload only when SENTRY_AUTH_TOKEN is set (Vercel build).
module.exports = withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
