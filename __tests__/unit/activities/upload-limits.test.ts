import { describe, expect, it } from '@jest/globals';
import {
  MAX_PAGE_BYTES,
  newPagesError,
  pageFileError,
  sortPagesByName,
} from '@/lib/activities/uploadLimits';

const file = (name: string, type = 'image/png', size = 1000) =>
  new File([new Uint8Array(size)], name, { type });

describe('sortPagesByName', () => {
  it('orders numerically ("pagina-2" before "pagina-10")', () => {
    const names = ['pagina-10.png', 'pagina-2.png', 'pagina-1.png'];
    expect(
      sortPagesByName(names.map((name) => ({ name }))).map((f) => f.name)
    ).toEqual(['pagina-1.png', 'pagina-2.png', 'pagina-10.png']);
  });
});

describe('pageFileError', () => {
  it('accepts PDF, PNG and JPG under the size cap', () => {
    expect(pageFileError(file('a.pdf', 'application/pdf'))).toBeNull();
    expect(pageFileError(file('a.png'))).toBeNull();
    expect(pageFileError(file('a.jpg', 'image/jpeg'))).toBeNull();
    expect(
      pageFileError(file('a.png', 'image/png', MAX_PAGE_BYTES))
    ).toBeNull();
  });

  it('rejects other types and pages over the cap', () => {
    expect(pageFileError(file('a.gif', 'image/gif'))).toMatch(
      /PDF, PNG ou JPG/
    );
    expect(
      pageFileError(file('a.png', 'image/png', MAX_PAGE_BYTES + 1))
    ).toMatch(/até 4 MB/);
  });
});

describe('newPagesError', () => {
  const pages = (n: number) =>
    Array.from({ length: n }, (_, i) => file(`${i}.png`));

  it('allows up to 10 pages in total', () => {
    expect(newPagesError(pages(10))).toBeNull();
    expect(newPagesError(pages(3), 7)).toBeNull();
  });

  it('counts the pages the activity keeps', () => {
    expect(newPagesError(pages(11))).toMatch(/você escolheu 11/);
    expect(newPagesError(pages(4), 7)).toMatch(/ficariam 11/);
  });
});
