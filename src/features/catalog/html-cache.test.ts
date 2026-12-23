import { beforeEach, expect, it, vi } from "vitest";

const megabyte = 1024 * 1024;

async function load() {
  vi.resetModules();
  return (await import("./html-cache")).htmlCache;
}

beforeEach(() => {
  vi.stubGlobal("htmlCache", undefined);
  return () => vi.unstubAllGlobals();
});

it("is one cache for all copies of the module", async () => {
  expect(await load()).toBe(await load());
});

it("holds 16 MB at two bytes per character", async () => {
  const cache = await load();
  const html = "x".repeat(megabyte - 1);
  for (const key of "abcdefgh") cache.set(key, html);
  expect([...cache.keys()].sort().join("")).toBe("abcdefgh");
  cache.set("i", html);
  expect([...cache.keys()].sort().join("")).toBe("bcdefghi");
});
