import { describe, expect, it } from "vitest";
import { clientEvents, resultsShown } from "./bank-events";
import { recommendationOf } from "./queue/recommendation";

const schemaOf = (name: string) =>
  clientEvents.find((event) => event.name === name)?.props;

const picked = recommendationOf(
  "rail_upcoming",
  "complex-numbers",
  { id: "kb-003", repeat: true, reason: "repeatDue", chance: 0.71234 },
  2,
);

describe("bank events", () => {
  it("accepts a recommendation built from a pick", () => {
    expect(schemaOf("recommendation_made")?.parse(picked)).toEqual({
      surface: "rail_upcoming",
      task_id: "kb-003",
      topic: "complex-numbers",
      algo_version: 5,
      repeat: true,
      reason: "repeatDue",
      chance: 0.712,
      slot: 2,
    });
  });

  it.each([
    ["no pick", undefined],
    ["a pick without a reason (the fallback start)", { id: "kb-003" }],
  ])("builds nothing from %s", (_, pick) => {
    expect(
      recommendationOf("bank_tab", "complex-numbers", pick),
    ).toBeUndefined();
  });

  it("records a search by its length and drops empty filters", () => {
    const shown = resultsShown(
      { q: "kvadratna", topic: "logarithms", level: null, number: 3 },
      0,
    );
    expect(schemaOf("bank_results_shown")?.parse(shown)).toEqual({
      topic: "logarithms",
      number: 3,
      q_len: 9,
      results: 0,
    });
  });

  it("leaves out filter values the catalog does not know", () => {
    const shown = resultsShown({ topic: "astrology", number: 12 }, 0);
    expect(schemaOf("bank_results_shown")?.parse(shown)).toEqual({
      results: 0,
    });
  });

  it("never accepts the search text itself", () => {
    const accepts = (value: object) =>
      schemaOf("bank_results_shown")?.safeParse(value).success;
    expect(accepts({ results: 1 })).toBe(true);
    expect(accepts({ results: 1, q: "kvadratna" })).toBe(false);
  });
});
