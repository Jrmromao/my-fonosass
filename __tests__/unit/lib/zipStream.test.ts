import { beforeAll, describe, expect, it } from '@jest/globals';
import { unzipSync } from 'fflate';

// The jsdom test environment lacks these Node globals.
beforeAll(() => {
  const web = require('node:stream/web');
  const util = require('node:util');
  Object.assign(globalThis, {
    ReadableStream: web.ReadableStream,
    TextEncoder: util.TextEncoder,
    TextDecoder: util.TextDecoder,
  });
});

const enc = (s: string) => new TextEncoder().encode(s);

async function readAll(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

const chunked = (text: string) => async () =>
  (async function* () {
    yield enc(text.slice(0, 3));
    yield enc(text.slice(3));
  })();

describe('zipStream', () => {
  it('builds a valid zip with entries in order and accented names', async () => {
    const { zipStream } = await import('@/lib/files/zipStream');
    const zip = await readAll(
      zipStream([
        { name: 'A (página 1 de 2).pdf', open: chunked('hello world') },
        { name: 'A (página 2 de 2).pdf', open: chunked('second') },
      ])
    );
    const files = unzipSync(zip);
    expect(Object.keys(files)).toEqual([
      'A (página 1 de 2).pdf',
      'A (página 2 de 2).pdf',
    ]);
    expect(new TextDecoder().decode(files['A (página 1 de 2).pdf'])).toBe(
      'hello world'
    );
    expect(new TextDecoder().decode(files['A (página 2 de 2).pdf'])).toBe(
      'second'
    );
  });

  it('errors the stream when a file cannot be read', async () => {
    const { zipStream } = await import('@/lib/files/zipStream');
    const stream = zipStream([
      {
        name: 'broken.pdf',
        open: async () => {
          throw new Error('S3 down');
        },
      },
    ]);
    await expect(readAll(stream)).rejects.toThrow('S3 down');
  });
});
