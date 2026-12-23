import { describe, expect, it } from "vitest";
import { customTaskIds, setId } from "./variant-id";

describe("customTaskIds", () => {
  const exists = (id: string) => id !== "gone-1";

  it("returns the tasks of a set whose tasks all exist", () => {
    expect(customTaskIds("set-kb-001.log-002", 10, exists)).toEqual([
      "kb-001",
      "log-002",
    ]);
  });

  it("is undefined when a task is missing", () => {
    expect(customTaskIds("set-kb-001.gone-1", 10, exists)).toBeUndefined();
  });

  it("is undefined for a set larger than the exam", () => {
    expect(customTaskIds("set-kb-001.log-002", 1, exists)).toBeUndefined();
  });

  it("counts a repeated task once", () => {
    expect(customTaskIds("set-kb-001.kb-001", 1, exists)).toEqual(["kb-001"]);
  });

  it("reads what setId writes", () => {
    const ids = ["a-1", "b-2"];
    expect(customTaskIds(setId(ids), 10, exists)).toEqual(ids);
  });

  it.each(["daily-2026-10-08", "random-0a1b2c3d", "set-", "ftn-p1-2025"])(
    "is undefined for %s",
    (id) => {
      expect(customTaskIds(id, 10, exists)).toBeUndefined();
    },
  );
});
