import { describe, expect, it } from "vitest";
import {
  answerSaved,
  answerSubmitted,
  clientEvents,
  helpRevealed,
  taskOpened,
  taskReported,
  taskResumed,
  taskSkipped,
} from "./practice-events";

const events = [
  ...clientEvents,
  taskOpened,
  taskResumed,
  answerSubmitted,
  answerSaved,
  helpRevealed,
  taskSkipped,
  taskReported,
];

const schemaOf = (name: string) =>
  events.find((event) => event.name === name)?.props;

describe("practice events", () => {
  it.each([
    [
      "answer_input",
      "answer",
      {
        context: "practice",
        task_id: "eks-001",
        fields: 1,
        inputs: 1,
        deletes: 0,
        pastes: 0,
        vk_inputs: 0,
      },
    ],
    [
      "task_reported",
      "message",
      {
        task_id: "eks-001",
        topic: "exponential-equations",
        task_type: "substitution",
        difficulty: 1,
        level: "easy",
        key_rev: "a1b2c3",
        hints_available: 2,
        parts: 1,
        kind: "answer",
        has_message: true,
        message_len: 3,
      },
    ],
  ])("%s never accepts the %s itself", (name, key, props) => {
    const accepts = (value: object) => schemaOf(name)?.safeParse(value).success;
    expect(accepts(props)).toBe(true);
    expect(accepts({ ...props, [key]: "x=2" })).toBe(false);
  });

  it("never uses OpenPanel's reserved keys", () => {
    const keys = events.flatMap(({ props }) => Object.keys(props.shape));
    expect(keys.filter((key) => key.startsWith("__"))).toEqual([]);
  });
});
