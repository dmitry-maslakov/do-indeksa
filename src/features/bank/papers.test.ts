import { describe, expect, it, vi } from "vitest";
import { bankOf } from "@/features/catalog/tasks";
import { noId } from "@/server/profile";
import { nextTasks } from "./queue/queue";
import { hasPapers, searchBank } from "./search";

const papers = "ftn-p1";
const none = "etf-math";
const topic = "exponential-equations";

vi.mock("content-collections", async (importOriginal) => {
  const content = await importOriginal<typeof import("content-collections")>();
  const source = "FTN prijemni 2020, zadatak 4";
  return {
    ...content,
    allTasks: content.allTasks.map((task) => ({
      ...task,
      difficulty: 1,
      source: ["eks-001", "eks-002"].includes(task.id) ? source : task.source,
    })),
  };
});

vi.mock("@/features/progress/attempt-log", () => ({
  getTaskLogs: async () => ({ firstAttempts: [], taskLogs: [] }),
  getActivity: async () => [],
}));

vi.mock("@/server/db", () => ({ db: {} }));

vi.mock("@/server/profile", () => ({ noId: "nobody" }));

describe("past papers", () => {
  it("come first only in an exam of their faculty", () => {
    const ids = (examId: string) => bankOf(examId).idsByTopic.get(topic);
    expect(ids(papers)).toEqual(["eks-001", "eks-002", "eks-003"]);
    expect(ids(none)).toEqual(["eks-003", "eks-001", "eks-002"]);
  });

  it("start a topic only in an exam of their faculty", async () => {
    const start = async (examId: string) =>
      (await nextTasks(noId, examId, [topic])).get(topic)?.id;
    expect(await start(papers)).toBe("eks-001");
    expect(await start(none)).toBe("eks-003");
  });

  it("are a source only in an exam of their faculty", () => {
    expect(hasPapers(papers)).toBe(true);
    expect(hasPapers(none)).toBe(false);
  });

  it("are never among our own tasks", () => {
    const ours = searchBank(none, { source: "ours" }).map(({ id }) => id);
    expect(ours).toContain("eks-003");
    expect(ours).not.toContain("eks-001");
  });
});
