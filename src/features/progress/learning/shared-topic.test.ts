import { describe, expect, it, vi } from "vitest";
import { learningAsOf } from "./build-learning";
import { freshTasks } from "./knowledge/task-value";
import { at, days, submit, taskLog } from "./task-log.fixture";

vi.mock("content-collections", async (importOriginal) => {
  const content = await importOriginal<typeof import("content-collections")>();
  return {
    ...content,
    allTasks: content.allTasks.map((task) =>
      task.id === "eks-002"
        ? { ...task, exams: ["etf-math"], type: "own-type" }
        : task,
    ),
  };
});

const topic = "exponential-equations";

const logs = [
  taskLog({ taskId: "eks-002", topic, submits: [submit(0, ["right"])] }),
];

const learningOf = (examId: string, taskLogs = logs) =>
  learningAsOf(
    examId,
    { logs: taskLogs, activity: [] },
    at(days(1)),
  )(at(days(1)));

describe("a task that only another exam offers", () => {
  it("moves the shared topic", () => {
    const statusWith = (taskLogs: typeof logs) =>
      learningOf("ftn-p1", taskLogs).topics.get(topic)?.status;
    expect(statusWith([])?.state).toBe("notStarted");
    expect(statusWith(logs)?.state).toBe("warming");
    expect(statusWith(logs)?.fill).toBeGreaterThan(statusWith([])?.fill ?? 1);
  });

  it("is offered in its own exam only", () => {
    const offered = (examId: string) =>
      freshTasks(learningOf(examId, []).knowledge);
    expect(offered("etf-math")).toContain("eks-002");
    expect(offered("ftn-p1")).not.toContain("eks-002");
  });

  it("gives its type to its own exam only", () => {
    const typesIn = (examId: string) =>
      learningOf(examId)
        .knowledge.profile.topics.get(topic)
        ?.types.map((t) => t.type);
    expect(typesIn("etf-math")).toContain("own-type");
    expect(typesIn("ftn-p1")).not.toContain("own-type");
  });
});
