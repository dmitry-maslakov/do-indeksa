import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const dsn = "https://key@o1.ingest.de.sentry.io/2";
const envelope = (to: string) =>
  `${JSON.stringify({ dsn: to })}\n{"type":"event"}\n{"message":"broken"}\n`;
const upstream = vi.fn<typeof fetch>();

const post = (headers: Record<string, string> = {}, text = envelope(dsn)) =>
  POST(
    new Request("https://doindeksa.rs/api/monitoring", {
      method: "POST",
      body: text,
      headers: {
        host: "doindeksa.rs",
        origin: "https://doindeksa.rs",
        "sec-fetch-site": "same-origin",
        "content-length": String(text.length),
        ...headers,
      },
    }),
  );

describe("POST /api/monitoring", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", dsn);
    vi.stubGlobal("fetch", upstream);
    upstream.mockReset().mockResolvedValue(new Response("{}"));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends the report body and its content type only", async () => {
    const response = await post({
      cookie: "a=1",
      authorization: "Bearer a",
      "cf-connecting-ip": "192.0.2.1",
    });
    expect(response.status).toBe(200);
    const [url, init] = upstream.mock.calls[0] ?? [];
    expect(url).toMatch(/^https:\/\/o1\.ingest\.de\.sentry\.io\/api\/2\//);
    expect([...new Headers(init?.headers)]).toEqual([
      ["content-type", "application/x-sentry-envelope"],
    ]);
    expect(await new Response(init?.body).text()).toBe(envelope(dsn));
  });

  it("returns the rate limits and no other header", async () => {
    upstream.mockResolvedValue(
      new Response(null, {
        status: 429,
        headers: {
          "retry-after": "60",
          "x-sentry-rate-limits": "60:error:key",
          "content-encoding": "gzip",
          "set-cookie": "b=2",
        },
      }),
    );
    const response = await post();
    expect(response.status).toBe(429);
    expect([...response.headers]).toEqual([
      ["retry-after", "60"],
      ["x-sentry-rate-limits", "60:error:key"],
    ]);
  });

  it.each([
    ["a cross-site request", { "sec-fetch-site": "cross-site" }, 403],
    ["another origin", { origin: "https://evil.test" }, 403],
    ["an oversized body", { "content-length": String(2 ** 20 + 1) }, 413],
  ])("refuses %s", async (_, headers, status) => {
    expect((await post(headers)).status).toBe(status);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("refuses a report for another project", async () => {
    const other = envelope("https://key@o1.ingest.de.sentry.io/3");
    expect((await post({}, other)).status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("does not exist without a project", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    expect((await post()).status).toBe(404);
  });
});
