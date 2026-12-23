import "server-only";

export function refusal(headers: Headers, maxBytes: number) {
  const length = headers.get("content-length");
  if (length === null) return 411;
  if (Number(length) > maxBytes) return 413;
  const origin = URL.parse(headers.get("origin") ?? "");
  if (
    headers.get("sec-fetch-site") === "cross-site" ||
    origin?.host !== headers.get("host")
  )
    return 403;
}
