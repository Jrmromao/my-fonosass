/**
 * @jest-environment node
 */
// "Recursos Grátis" is switched off: no link, no page, no sitemap entry.
import { describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// The shared next/server mock has no NextResponse constructor.
jest.mock('next/server', () => ({ NextResponse: Response }));
jest.mock('@/app/db', () => ({
  prisma: {
    resource: {
      findMany: async () => [
        { id: 'r1', slug: 'atividade-gratis', updatedAt: new Date() },
      ],
    },
  },
}));
jest.mock('@/lib/publicCatalog', () => ({
  getPublicTopicCounts: async () => new Map(),
}));

import { GET } from '@/app/sitemap.xml/route';
import LandingFooter from '@/components/layout/LandingFooter';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const config = require('../../../next.config.js');

describe('free resources are hidden', () => {
  it('should send every /recursos-gratuitos URL to a path with no page', async () => {
    const { beforeFiles } = await config.rewrites();
    expect(beforeFiles.map((r: { source: string }) => r.source)).toEqual([
      '/recursos-gratuitos',
      '/recursos-gratuitos/:path*',
    ]);
  });

  it('should not link to them from the footer', () => {
    const html = renderToStaticMarkup(createElement(LandingFooter));
    expect(html).not.toContain('recursos-gratuitos');
    expect(html).toContain('href="/dpo"');
  });

  it('should leave them out of the sitemap', async () => {
    const xml = await (await GET()).text();
    expect(xml).toContain('<urlset');
    expect(xml).not.toContain('recursos-gratuitos');
  });
});
