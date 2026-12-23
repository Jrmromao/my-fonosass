// Image shown when a page is shared (WhatsApp, Facebook, LinkedIn, X).
//
// Every page that sets its own `openGraph` must include SHARE_IMAGES: Next.js
// replaces the layout's whole openGraph block, images included, and WhatsApp
// then falls back to twitter:image or shows nothing.
//
// To change the image, upload it under a NEW file name: .png files are served
// with a one-year immutable cache (next.config.js), so overwriting the same
// file keeps the old image for a year. 1200x630.

// v2: phonemes AND themes. v1 stays in public/ for previews already cached
// by WhatsApp/Facebook; delete it once those have expired.
export const SHARE_IMAGE_URL = '/images/share-almanaque-v2.png';

export const SHARE_IMAGES = [
  {
    url: SHARE_IMAGE_URL,
    width: 1200,
    height: 630,
    alt: 'Almanaque da Fala: atividades de fonoaudiologia organizadas por fonema e por tema',
  },
];
