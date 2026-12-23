import { describe, expect, it } from "vitest";
import { taskFacts, tasks } from "@/features/catalog/tasks";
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

const session = {
  task_session_id: "6f1d3c1e-2a51-4c36-9a5e-3b1e0e6b4b8a",
  session_kind: "first",
  attempts_before: 1,
  last_verdict: "wrong",
  hints_before: 1,
  solution_before: false,
  answer_before: false,
  since_open_ms: 41_000,
};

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

  it("accepts the facts of every task", () => {
    const rejected = tasks.filter(
      ({ id }) =>
        !taskSkipped.props.safeParse({ ...taskFacts("ftn-p1", id), ...session })
          .success,
    );
    expect(rejected.map(({ id }) => id)).toEqual([]);
  });

  it("never uses OpenPanel's reserved keys", () => {
    const keys = events.flatMap(({ props }) => Object.keys(props.shape));
    expect(keys.filter((key) => key.startsWith("__"))).toEqual([]);
  });
});
