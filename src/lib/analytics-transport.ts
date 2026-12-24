export const batchBytes = 32 * 1024;

export const isUtm = (key: string) => key.startsWith("utm_");

export function utmOnly(url: URL) {
  for (const key of [...url.searchParams.keys()])
    if (!isUtm(key)) url.searchParams.delete(key);
  return url;
}
