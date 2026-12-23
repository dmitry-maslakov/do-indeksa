import type { Task } from "content-collections";
import { expect, it } from "vitest";
import { getTask, renderStatement, tasks } from "@/features/catalog/tasks";
import { previewOf } from "./task-preview";

it("names a queue row without LaTeX", () => {
  expect(previewOf("eks-001").label).toBe("Rešiti jednačinu 4^x−3⋅2^x−4=0.");
  for (const { id } of tasks) expect(previewOf(id).label).not.toMatch(/[\\$]/);
});

it("differs from a statement with the same source", async () => {
  const task = getTask("eks-001") as Task;
  const statement = await renderStatement({ ...task, text: task.preview });
  const { html, label } = previewOf(task.id);
  expect(statement).toContain("<p>");
  expect(html).not.toContain("<p>");
  expect(label).not.toContain("<");
});
