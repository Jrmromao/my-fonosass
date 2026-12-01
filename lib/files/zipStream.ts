import { Zip, ZipPassThrough } from 'fflate';

export interface ZipEntry {
  /** Name inside the zip. */
  name: string;
  /** Opens the file content; called one entry at a time. */
  open: () => Promise<AsyncIterable<Uint8Array>>;
}

/**
 * Streams a zip made of `entries`. PDFs and images are already compressed,
 * so entries are stored without compression (fast, low CPU). Entries are read
 * one after another, so memory stays small and the response can start early.
 */
export function zipStream(entries: ZipEntry[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      const zip = new Zip((error, chunk, final) => {
        if (error) {
          controller.error(error);
          return;
        }
        controller.enqueue(chunk);
        if (final) controller.close();
      });

      void (async () => {
        try {
          for (const entry of entries) {
            const file = new ZipPassThrough(entry.name);
            zip.add(file);
            for await (const chunk of await entry.open()) {
              file.push(chunk, false);
            }
            file.push(new Uint8Array(0), true);
          }
          zip.end();
        } catch (error) {
          controller.error(error);
        }
      })();
    },
  });
}
