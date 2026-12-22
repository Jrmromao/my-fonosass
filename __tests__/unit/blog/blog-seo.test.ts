import {
  getAllPosts,
  getPostBySlug,
  parseBlogPost,
  postLastModified,
  latestPostModified,
} from '@/lib/blog';
import {
  BLOG_AUTHORS,
  blogAuthorPath,
  getBlogAuthorByName,
  getBlogAuthorBySlug,
} from '@/lib/blog/authors';
import {
  blogPostOgImageUrl,
  blogPostUrl,
  buildArticleStructuredData,
  buildFaqStructuredData,
} from '@/lib/blog/structuredData';
import {
  TOPIC_RELATED_POSTS,
  getTopicRelatedPosts,
} from '@/lib/blog/topicPosts';
import { listPublicTopics } from '@/lib/publicTopics';

const minimalFrontMatter = `---
title: "Post de teste"
excerpt: "Resumo de teste"
date: "2026-01-10"
author: "Eliane Mota"
---

Conteúdo de teste.
`;

describe('Blog SEO - frontmatter', () => {
  it('defaults faq to an empty array and updated to undefined', () => {
    const post = parseBlogPost('post-de-teste', minimalFrontMatter);
    expect(post.faq).toEqual([]);
    expect(post.updated).toBeUndefined();
  });

  it('parses updated and faq entries', () => {
    const post = parseBlogPost(
      'post-de-teste',
      `---
title: "Post de teste"
excerpt: "Resumo de teste"
date: "2026-01-10"
updated: "2026-02-20"
author: "Eliane Mota"
faq:
  - question: "Pergunta?"
    answer: "Resposta."
---

Conteúdo.
`
    );
    expect(post.updated).toBe('2026-02-20');
    expect(post.faq).toEqual([{ question: 'Pergunta?', answer: 'Resposta.' }]);
  });

  it('rejects a non-existent updated date', () => {
    expect(() =>
      parseBlogPost(
        'post-de-teste',
        minimalFrontMatter.replace(
          'author: "Eliane Mota"',
          'author: "Eliane Mota"\nupdated: "2026-02-30"'
        )
      )
    ).toThrow(/updated/);
  });

  it('rejects faq entries missing answer', () => {
    expect(() =>
      parseBlogPost(
        'post-de-teste',
        `${minimalFrontMatter.replace(
          'author: "Eliane Mota"',
          'author: "Eliane Mota"\nfaq:\n  - question: "Só pergunta"'
        )}`
      )
    ).toThrow(/faq/);
  });
});

describe('Blog SEO - last modified dates', () => {
  it('uses updated when it is later than the publish date', () => {
    expect(
      postLastModified({ date: '2026-01-10', updated: '2026-02-20' })
    ).toBe('2026-02-20');
  });

  it('falls back to date when updated is absent or earlier', () => {
    expect(postLastModified({ date: '2026-01-10' })).toBe('2026-01-10');
    expect(
      postLastModified({ date: '2026-01-10', updated: '2026-01-05' })
    ).toBe('2026-01-10');
  });

  it('finds the latest modified date across posts', () => {
    expect(
      latestPostModified([
        { date: '2026-01-10', updated: '2026-03-01' },
        { date: '2026-02-15' },
      ])
    ).toBe('2026-03-01');
    expect(latestPostModified([])).toBeNull();
  });
});

describe('Blog SEO - authors', () => {
  it('resolves Eliane Mota by name and slug', () => {
    const author = getBlogAuthorByName('Eliane Mota');
    expect(author).not.toBeNull();
    expect(author?.slug).toBe('eliane-mota');
    expect(getBlogAuthorBySlug('eliane-mota')).toEqual(author);
    expect(author?.instagram).toBe('https://www.instagram.com/fonoeliane');
    expect(blogAuthorPath('eliane-mota')).toBe('/blog/autora/eliane-mota');
  });

  it('returns null for unknown authors', () => {
    expect(getBlogAuthorByName('Dra. Ana Silva')).toBeNull();
    expect(getBlogAuthorBySlug('inexistente')).toBeNull();
  });

  it('registers every author used in posts, matching the name exactly', () => {
    const authorNames = new Set(getAllPosts().map((post) => post.author));
    for (const name of authorNames) {
      expect(getBlogAuthorByName(name)).not.toBeNull();
    }
  });
});

describe('Blog SEO - structured data', () => {
  const post = getPostBySlug('fonema-s-exercicios-terapia-fala');

  it('finds the /s/ article with FAQ and all requested fields', () => {
    expect(post).not.toBeNull();
    if (!post) return;
    expect(post.faq.length).toBeGreaterThanOrEqual(3);
    expect(post.seo?.title).toBeDefined();
    expect(post.author).toBe('Eliane Mota');
    expect(post.content).toContain('(/atividades/fonema-s)');
    expect(post.content).toContain('(/atividades/fonema-z)');
    expect(post.content).toContain('(/atividades/arquifonema-s)');
    expect(post.content).toContain(
      '(/blog/exercicios-de-fonema-r-para-fazer-em-casa)'
    );
  });

  it('article JSON-LD carries author URL, sameAs, image and dateModified', () => {
    if (!post) throw new Error('post de teste ausente');
    const author = getBlogAuthorByName(post.author);
    const jsonLd = buildArticleStructuredData(post, author);
    expect(jsonLd['@type']).toBe('Article');
    expect(jsonLd.dateModified).toBe(postLastModified(post));
    expect(jsonLd.url).toBe(blogPostUrl(post.slug));
    expect((jsonLd.author as Record<string, unknown>).url).toBe(
      'https://www.almanaquedafala.com.br/blog/autora/eliane-mota'
    );
    expect((jsonLd.author as Record<string, unknown>).sameAs).toEqual([
      'https://www.instagram.com/fonoeliane',
    ]);
    expect((jsonLd.image as Array<Record<string, unknown>>)[0].url).toBe(
      blogPostOgImageUrl(post.slug)
    );
    expect((jsonLd.publisher as Record<string, unknown>).logo).toBeDefined();
  });

  it('builds FAQPage JSON-LD with every FAQ entry', () => {
    if (!post) throw new Error('post de teste ausente');
    const faqJsonLd = buildFaqStructuredData(post);
    expect(faqJsonLd?.['@type']).toBe('FAQPage');
    expect(
      (faqJsonLd?.mainEntity as Array<Record<string, unknown>>).length
    ).toBe(post.faq.length);
  });

  it('returns null FAQ JSON-LD when a post has no FAQ', () => {
    const simple = parseBlogPost('post-de-teste', minimalFrontMatter);
    expect(buildFaqStructuredData(simple)).toBeNull();
  });
});

describe('Blog SEO - topic related posts', () => {
  const postSlugs = new Set(getAllPosts().map((post) => post.slug));
  const topicSlugs = new Set(listPublicTopics().map((t) => t.publicSlug));

  it('maps only existing topics and existing posts', () => {
    for (const [topicSlug, slugs] of Object.entries(TOPIC_RELATED_POSTS)) {
      expect(topicSlugs.has(topicSlug)).toBe(true);
      expect(slugs.length).toBeGreaterThan(0);
      for (const slug of slugs) {
        expect(postSlugs.has(slug)).toBe(true);
      }
    }
  });

  it('links the /s/ topic and related topics to the /s/ article', () => {
    for (const topic of [
      'fonema-s',
      'fonema-z',
      'arquifonema-s',
      'fonema-ch',
    ]) {
      expect(getTopicRelatedPosts(topic).map((post) => post.slug)).toContain(
        'fonema-s-exercicios-terapia-fala'
      );
    }
    expect(getTopicRelatedPosts('topico-inexistente')).toEqual([]);
  });
});

describe('Blog SEO - old post author consistency', () => {
  it('does not credit Ana Silva on the exercises post', () => {
    const post = getPostBySlug('exercicios-essenciais-terapia-fala');
    expect(post).not.toBeNull();
    expect(post?.content).not.toContain('Ana Silva');
    expect(post?.content).toContain('/blog/autora/eliane-mota');
  });

  it('all registered authors have a photo path and bio', () => {
    for (const author of Object.values(BLOG_AUTHORS)) {
      expect(author.photo.startsWith('/images/')).toBe(true);
      expect(author.bio.length).toBeGreaterThan(20);
    }
  });
});
