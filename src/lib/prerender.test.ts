import { expect, it } from "vitest";
import { prerendered } from "./prerender";

it("falls back to one page, since Next rejects an empty list", () => {
  expect(prerendered(["b", "c"], ["a", "b", "c"])).toEqual(["b", "c"]);
  expect(prerendered([], ["a", "b", "c"])).toEqual(["a"]);
});
