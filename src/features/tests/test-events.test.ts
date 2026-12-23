import { describe, expect, it } from "vitest";
import { clientEvents, testFinished } from "./test-events";

const facts = {
  test_session_id: "6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b",
  variant_id: "ftn-p1-2025",
  variant_kind: "official",
  tasks: 10,
  minutes: 240,
};

const schemaOf = (name: string) =>
  clientEvents.find((event) => event.name === name)?.props;

describe("test events", () => {
  it("counts a duration skewed by the clock as zero", () => {
    const resumed = { ...facts, from: "server", away_ms: -40, answered: 2 };
    expect(schemaOf("test_resumed")?.parse(resumed)).toMatchObject({
      away_ms: 0,
    });
  });

  it("counts a test started from an unknown place as direct", () => {
    const started = { ...facts, via: "picker", placement: "home_hero" };
    expect(schemaOf("test_started")?.parse(started)).toEqual({
      ...facts,
      via: "direct",
    });
    expect(schemaOf("test_started")?.parse(facts)).toMatchObject({
      via: "direct",
    });
  });

  it("never uses OpenPanel's reserved keys", () => {
    const keys = [...clientEvents, testFinished].flatMap(({ props }) =>
      Object.keys(props.shape),
    );
    expect(keys.filter((key) => key.startsWith("__"))).toEqual([]);
  });
});
