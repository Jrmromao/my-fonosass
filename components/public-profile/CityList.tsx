import { UFS } from '@/lib/geo/ufs';
import { cityPath } from '@/lib/public-profile/options';
import type { CityWithProfiles } from '@/lib/public-profile/service';
import Link from 'next/link';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

const ufName = (code: string) => UFS.find((u) => u.code === code)?.name ?? code;

/** Cities with published profiles, grouped by state, as links. */
export function CityList({
  cities,
  showState = true,
}: {
  cities: CityWithProfiles[];
  showState?: boolean;
}) {
  const byUf = new Map<string, CityWithProfiles[]>();
  for (const c of cities) byUf.set(c.uf, [...(byUf.get(c.uf) ?? []), c]);

  return (
    <div className="space-y-8">
      {[...byUf.entries()].map(([uf, list]) => (
        <section key={uf}>
          {showState && (
            <h3 className="mb-3 font-display text-lg font-bold">
              <Link
                href={`/fonoaudiologia/${uf.toLowerCase()}`}
                className={`rounded-sm hover:underline ${focusRing}`}
              >
                {ufName(uf)}
              </Link>
            </h3>
          )}
          <ul className="flex flex-wrap gap-2">
            {list.map((c) => (
              <li key={c.code}>
                <Link
                  href={cityPath(c.uf, c.slug)}
                  className={`inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-4 py-2 text-sm font-semibold text-neutral-800 hover:border-coral-500 hover:bg-coral-50 ${focusRing}`}
                >
                  {c.name}
                  <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
                    {c.count}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
