import { uniq } from "es-toolkit";
import { describe, expect, it, vi } from "vitest";
import { nextTasks } from "@/features/bank/queue/queue";
import { noId } from "@/server/profile";
import { firstTasks } from "./first-tasks";

const exam = "ftn-p1";

vi.mock("content-collections", async (importOriginal) => {
  const content = await importOriginal<typeof import("content-collections")>();
  const task = content.allTasks.find((t) => t.id === "eks-001");
  const own = (id: string, difficulty: number) => ({ ...task, id, difficulty });
  return {
    ...content,
    allTasks: [
      ...Array.from({ length: 30 }, (_, i) => own(`easy-${i}`, 1)),
      own("start", 2),
      { ...own("paper", 5), source: "FTN prijemni 2020, zadatak 4" },
    ],
    allVariants: [],
  };
});

vi.mock("@/features/progress/attempt-log", () => ({
  getTaskLogs: async () => [],
  getActivity: async () => [],
}));

vi.mock("@/server/db", () => ({ db: {} }));

vi.mock("@/server/profile", () => ({ noId: "nobody" }));

describe("firstTasks", () => {
  it("has the first task of a student without history", async () => {
    const next = await nextTasks(noId, exam);
    expect([...next.values()].map((pick) => pick.id)).toEqual(["start"]);
    expect(await firstTasks(exam)).toContain("start");
  });

  it("has every past paper and 25 picks of a topic, once each", async () => {
    const ids = await firstTasks(exam);
    expect(ids[0]).toBe("paper");
    expect(ids.length).toBe(26);
    expect(uniq(ids)).toEqual(ids);
  });
});
