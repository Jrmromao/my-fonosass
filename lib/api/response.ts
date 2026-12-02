import { NextResponse } from 'next/server';

/**
 * The one response shape for API routes (see .kiro/rules.md, "API responses"):
 *
 *   { success: true,  data?: T, pagination?: {...} }
 *   { success: false, error: string, fields?: {...} }
 *
 * `error` is a short message safe to show the user (pt-BR). Never put stack
 * traces, SQL or provider messages in it: log those with `logger.error`.
 *
 *   return apiOk({ posts }, { status: 201, noStore: true });
 *   return apiError('Texto inválido', 400, { noStore: true });
 */

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type ApiSuccess<T> = {
  success: true;
  data?: T;
  pagination?: Pagination;
};

export type ApiFailure = {
  success: false;
  error: string;
  /** Per-field validation messages, e.g. from zod's flatten().fieldErrors. */
  fields?: Record<string, string[] | undefined>;
};

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

interface Options {
  status?: number;
  /** Responses that depend on the user (most of them): never cache. */
  noStore?: boolean;
  headers?: HeadersInit;
  pagination?: Pagination;
}

export const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };

// Plain object, not a Headers instance: works with NextResponse and with the
// test mock of next/server, which spreads `init.headers`.
function headersFor(options: Options): Record<string, string> {
  const headers: Record<string, string> = {};
  new Headers(options.headers).forEach((value, key) => {
    headers[key] = value;
  });
  if (options.noStore) {
    headers['cache-control'] = NO_STORE_HEADERS['Cache-Control'];
  }
  return headers;
}

export function apiOk<T>(data?: T, options: Options = {}) {
  const body: ApiSuccess<T> = { success: true };
  if (data !== undefined) body.data = data;
  if (options.pagination) body.pagination = options.pagination;
  return NextResponse.json(body, {
    status: options.status ?? 200,
    headers: headersFor(options),
  });
}

export function apiError(
  error: string,
  status: number,
  options: Omit<Options, 'pagination'> & {
    fields?: ApiFailure['fields'];
  } = {}
) {
  const body: ApiFailure = { success: false, error };
  if (options.fields) body.fields = options.fields;
  return NextResponse.json(body, { status, headers: headersFor(options) });
}
