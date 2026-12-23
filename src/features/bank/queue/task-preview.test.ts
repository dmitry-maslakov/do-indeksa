import { expect, it } from "vitest";
import { tasks } from "@/features/catalog/tasks";
import { previewOf } from "./task-preview";

it("names a queue row without LaTeX", () => {
  expect(previewOf("eks-001").label).toBe("Rešiti jednačinu 4^x−3⋅2^x−4=0.");
  for (const { id } of tasks) expect(previewOf(id).label).not.toMatch(/[\\$]/);
});
