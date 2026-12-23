import { expect, it } from "vitest";
import { prerendered } from "./prerender";

const all = ["a", "b", "c"];
const own = ["b", "c"];

it("prerenders every own page in Serbian and one in another language", () => {
  expect(prerendered("sr-Latn", own, all)).toEqual(own);
  expect(prerendered("ru", own, all)).toEqual(["b"]);
  expect(prerendered("en", own)).toEqual(["b"]);
});

it("falls back to one page, since Next rejects an empty list", () => {
  expect(prerendered("sr-Latn", [], all)).toEqual(["a"]);
  expect(prerendered("ru", [], all)).toEqual(["a"]);
});
