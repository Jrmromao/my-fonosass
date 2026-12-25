import { describe, expect, it } from '@jest/globals';
import {
  convertMarkdownToHTML,
  renderResourcePdfHtml,
  type PDFContent,
} from '@/lib/resourcePdfHtml';

// Regression (OWASP 2026-12-25, M2): the resource PDF is rendered by a
// headless browser, so every database/admin field must be plain text, never
// markup.

const base: PDFContent = {
  title: 'Atividade de fala',
  description: 'Descrição curta',
  content: '# Título\n\nTexto **forte** e *ênfase*.',
  category: 'Fala',
  ageGroup: 'Crianças',
  tags: ['fala', 'leitura'],
  downloadCount: 12,
  rating: 4.5,
  createdAt: '2026-01-01',
};

describe('renderResourcePdfHtml', () => {
  it('escapes HTML in title, description, category, age group and tags', () => {
    const html = renderResourcePdfHtml({
      ...base,
      title: '<script>alert(1)</script>',
      description: '<img src=x onerror=alert(2)>',
      category: '<b>Fala</b>',
      ageGroup: '<i>Crianças</i>',
      tags: ['<svg onload=alert(3)>'],
    });

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img src=x onerror=alert(2)>');
    expect(html).not.toContain('<svg onload=alert(3)>');
    expect(html).not.toContain('<b>Fala</b>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(2)&gt;');
  });

  it('escapes raw HTML inside the markdown content but keeps markdown tags', () => {
    const html = renderResourcePdfHtml({
      ...base,
      content: '# Oi\n\n<img src=x onerror=alert(1)>\n\n**ok**',
    });

    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('<h1>Oi</h1>');
    expect(html).toContain('<strong>ok</strong>');
  });

  it('does not break on non-finite numeric fields', () => {
    const html = renderResourcePdfHtml({
      ...base,
      rating: Number.NaN,
      downloadCount: Number.POSITIVE_INFINITY,
    });
    expect(html).toContain('⭐ 0/5');
    expect(html).toContain('📥 0 downloads');
  });
});

describe('convertMarkdownToHTML', () => {
  it('escapes angle brackets and quotes before building tags', () => {
    const html = convertMarkdownToHTML('Texto com <script> e "aspas"');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&quot;aspas&quot;');
  });
});
