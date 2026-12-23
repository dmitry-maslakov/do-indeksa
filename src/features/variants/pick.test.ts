import { describe, expect, it } from "vitest";
import { pick } from "./pick";

const groups = [["a1", "a2"], ["b1"], [], ["c1", "c2", "c3"], ["d1"]];

describe("pick", () => {
  it("takes one item from distinct groups in group order", () => {
    const picked = pick(groups, 3);
    const indexes = picked.map((p) => groups.findIndex((g) => g.includes(p)));
    expect(picked).toHaveLength(3);
    expect(indexes).toEqual([...new Set(indexes)].sort((a, b) => a - b));
  });

  it("skips empty groups and caps the size", () => {
    expect(pick(groups, 10)).toHaveLength(4);
  });
});
