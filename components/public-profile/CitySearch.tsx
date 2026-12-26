'use client';

import { UFS } from '@/lib/geo/ufs';
import { CITY_PAGES_PATH, cityPath } from '@/lib/public-profile/options';
import { slugify } from '@/lib/text/slugify';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
const selectClass =
  'h-11 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 focus:border-coral-500 focus:outline-none focus:ring-2 focus:ring-coral-500/20 disabled:bg-neutral-50 disabled:text-neutral-500';

/**
 * State + city search for parents. Goes to /fonoaudiologia/<uf>/<cidade>,
 * or to the state page when no city is chosen.
 */
export function CitySearch({
  initialUf = '',
  initialCityCode,
}: {
  initialUf?: string;
  initialCityCode?: number;
}) {
  const router = useRouter();
  const [uf, setUf] = useState(initialUf);
  const [cityCode, setCityCode] = useState(
    initialCityCode ? String(initialCityCode) : ''
  );
  const [cities, setCities] = useState<{ code: number; name: string }[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!uf) {
      setCities([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/geo/municipios?uf=${uf}`)
      .then((res) => res.json())
      .then(
        (body: {
          success: boolean;
          data?: { code: number; name: string }[];
        }) => {
          if (!cancelled) setCities(body.success ? (body.data ?? []) : []);
        }
      )
      .catch(() => {
        if (!cancelled) setCities([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [uf]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uf) return;
    const city = cities.find((c) => String(c.code) === cityCode);
    router.push(
      city
        ? cityPath(uf, slugify(city.name))
        : `${CITY_PAGES_PATH}/${uf.toLowerCase()}`
    );
  };

  return (
    <form
      onSubmit={submit}
      role="search"
      aria-label="Buscar fonoaudiologia por estado e cidade"
      className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-[1fr_1.4fr_auto] sm:items-end"
    >
      <div>
        <label
          htmlFor="busca-uf"
          className="mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-600"
        >
          Estado
        </label>
        <select
          id="busca-uf"
          className={selectClass}
          value={uf}
          onChange={(e) => {
            setUf(e.target.value);
            setCityCode('');
          }}
        >
          <option value="">Escolha o estado</option>
          {UFS.map((u) => (
            <option key={u.code} value={u.code}>
              {u.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label
          htmlFor="busca-cidade"
          className="mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-600"
        >
          Cidade
        </label>
        <select
          id="busca-cidade"
          className={selectClass}
          value={cityCode}
          disabled={!uf || loading}
          onChange={(e) => setCityCode(e.target.value)}
        >
          <option value="">
            {!uf
              ? 'Escolha o estado primeiro'
              : loading
                ? 'Carregando cidades…'
                : 'Todas as cidades do estado'}
          </option>
          {cities.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        disabled={!uf}
        className={`inline-flex h-11 items-center justify-center gap-2 rounded-md bg-coral-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-coral-800 disabled:opacity-60 ${focusRing}`}
      >
        <Search className="h-4 w-4" aria-hidden />
        Buscar
      </button>
    </form>
  );
}
