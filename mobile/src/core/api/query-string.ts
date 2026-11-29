type QueryValue = string | number | null | undefined;

/** Builds `path?a=1&b=2`, skipping empty values. An array repeats its key (`service_id=a&service_id=b`), in order.
 *  Hand-rolled: React Native's URLSearchParams is incomplete. */
export function withQuery(path: string, params: Record<string, QueryValue | readonly QueryValue[]>): string {
  const parts = Object.entries(params)
    .flatMap(([k, v]) => (Array.isArray(v) ? (v as readonly QueryValue[]) : [v as QueryValue]).map((one) => [k, one] as const))
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `${path}?${parts.join('&')}` : path;
}

/** Splits `path?query` into the path and its decoded parameters (the mock's side of withQuery). `query` keeps the
 *  last value of a repeated key; `all` keeps every value, in order. */
export function parseQuery(full: string): { path: string; query: Record<string, string>; all: Record<string, string[]> } {
  const [path, qs = ''] = full.split('?');
  const query: Record<string, string> = {};
  const all: Record<string, string[]> = {};
  for (const pair of qs.split('&')) {
    if (!pair) continue;
    const [k, v = ''] = pair.split('=');
    const key = decodeURIComponent(k);
    const value = decodeURIComponent(v.replace(/\+/g, ' '));
    query[key] = value;
    (all[key] ??= []).push(value);
  }
  return { path, query, all };
}
