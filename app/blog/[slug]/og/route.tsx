import { getPostBySlug, postLastModified } from '@/lib/blog';
import { getBlogAuthorByName } from '@/lib/blog/authors';
import { readFile } from 'fs/promises';
import { ImageResponse } from 'next/og';
import path from 'path';

export const runtime = 'nodejs';

const SIZE = { width: 1200, height: 630 };

// Brand tokens from DESIGN_SYSTEM.md / app/globals.css (OG images are rendered
// by Satori, where Tailwind classes do not exist).
const COLORS = {
  lavender: '#f5f3ff',
  lavenderStrong: '#ede9fe',
  ink: '#2e1065',
  coral: '#d5342f',
  coralDark: '#b02b27',
  textSecondary: '#4b5563',
};

let fontPromise: Promise<Buffer> | null = null;

function loadFont(): Promise<Buffer> {
  fontPromise ??= readFile(
    path.join(process.cwd(), 'assets/fonts/Inter-Medium.ttf')
  );
  return fontPromise;
}

function titleSize(title: string): number {
  if (title.length > 66) return 50;
  if (title.length > 46) return 58;
  return 66;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const post = getPostBySlug(slug);

  if (!post) {
    return new Response('Artigo não encontrado', { status: 404 });
  }

  const author = getBlogAuthorByName(post.author);
  const role = post.authorRole ?? author?.role ?? 'Fonoaudióloga';
  const font = await loadFont();

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '64px 76px',
        background: COLORS.lavender,
        borderTop: `16px solid ${COLORS.coral}`,
        color: COLORS.ink,
        fontFamily: 'Inter',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              background: COLORS.coral,
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 26,
            }}
          >
            A
          </div>
          <span style={{ fontSize: 28 }}>Almanaque da Fala</span>
        </div>
        <span style={{ fontSize: 24, color: COLORS.textSecondary }}>Blog</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        <span style={{ fontSize: 24, color: COLORS.coralDark }}>
          Fonoaudiologia infantil
        </span>
        <span
          style={{
            fontSize: titleSize(post.title),
            lineHeight: 1.16,
            maxWidth: 1040,
          }}
        >
          {post.title}
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          paddingTop: 24,
          borderTop: `2px solid ${COLORS.lavenderStrong}`,
          fontSize: 24,
          color: COLORS.textSecondary,
        }}
      >
        <span>
          {post.author} · {role}
        </span>
        <span>
          {post.readingTime} min de leitura
          {postLastModified(post) !== post.date ? ' · atualizado' : ''}
        </span>
      </div>
    </div>,
    {
      ...SIZE,
      fonts: [
        {
          name: 'Inter',
          data: font,
          style: 'normal',
          weight: 500,
        },
      ],
      headers: {
        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      },
    }
  );
}
