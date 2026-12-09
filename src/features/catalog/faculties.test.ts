import { expect, it, vi } from "vitest";
import { faculties, facultyOf, getFaculty } from "./faculties";

vi.mock("content-collections", async (importOriginal) => {
  const content = await importOriginal<typeof import("content-collections")>();
  return {
    ...content,
    allExams: content.allExams.map((exam) => ({
      ...exam,
      open: exam.open && exam.faculty === "ftn",
    })),
  };
});

it("lists only faculties with an open exam and still reads the others", () => {
  expect(faculties.map((f) => f.id)).toEqual(["ftn"]);
  expect(getFaculty("etf")).toBeUndefined();
  expect(facultyOf("etf").short).toBe("ETF");
});
