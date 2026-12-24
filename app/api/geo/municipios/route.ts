import { apiError, apiOk } from '@/lib/api/response';
import { citiesOf } from '@/lib/geo/municipios';
import { isUfCode } from '@/lib/geo/ufs';
import type { NextRequest } from 'next/server';

/**
 * Cities of a UF (public IBGE data), for the profile form's city select.
 * Public and cacheable: the list changes only when IBGE creates a city.
 */
export async function GET(request: NextRequest) {
  const uf = request.nextUrl.searchParams.get('uf')?.toUpperCase();
  if (!isUfCode(uf)) {
    return apiError('Estado inválido.', 400);
  }
  return apiOk(
    citiesOf(uf).map(({ code, name }) => ({ code, name })),
    {
      headers: {
        'Cache-Control': 'public, max-age=86400, s-maxage=604800',
      },
    }
  );
}
