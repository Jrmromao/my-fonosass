import 'server-only';
import { slugify } from '@/lib/text/slugify';
import data from './municipios.json';
import type { UfCode } from './ufs';

/**
 * IBGE municipalities (public data), bundled so city names and URLs are
 * stable and never typed by hand. Regenerate with
 * `node scripts/build-municipios.mjs`. Server only: the file is ~140 KB.
 */
export interface City {
  /** IBGE code, e.g. 4205407. */
  code: number;
  name: string;
  /** URL segment, e.g. "florianopolis". */
  slug: string;
}

const RAW = data as unknown as Record<string, [number, string][]>;

const byUf = new Map<string, City[]>(
  Object.entries(RAW).map(([uf, list]) => [
    uf,
    list.map(([code, name]) => ({ code, name, slug: slugify(name) })),
  ])
);

/** Cities of a UF, sorted by name; empty for an unknown UF. */
export function citiesOf(uf: UfCode | string): City[] {
  return byUf.get(uf) ?? [];
}

export function findCityByCode(
  uf: UfCode | string,
  code: number
): City | undefined {
  return citiesOf(uf).find((c) => c.code === code);
}

export function findCityBySlug(
  uf: UfCode | string,
  slug: string
): City | undefined {
  return citiesOf(uf).find((c) => c.slug === slug);
}
