import { describe, expect, it } from "vitest";
import { gradeTask } from "./checker";
import { type AnswerForm, answerForms, servesTest } from "./forms";
import { getTask, renderParts, renderTask, taskFacts } from "./tasks";

const written = "eks-001";
const chosen = "log-002";
const both = "eks-002";

function taskIn(id: string, form?: AnswerForm) {
  const task = getTask(id, form);
  if (!task) throw new Error(`unknown task ${id}`);
  return task;
}

const gradesOf = (form: AnswerForm, answers: string[]) =>
  gradeTask(taskIn(both, form), answers).map((g) => g.outcome);

describe("the form of a task", () => {
  it.each(answerForms)("is its only one when the test is %s", (form) => {
    expect(taskIn(written, form)).toBe(taskIn(written));
    expect(taskIn(written, form)).toMatchObject({
      check: [{ expected: "2" }],
      choice: null,
    });
    expect(taskIn(chosen, form)).toBe(taskIn(chosen));
    expect(taskIn(chosen, form)).toMatchObject({
      check: [],
      choice: { correct: ["A"] },
    });
  });

  it("is written in practice when the task has both", () => {
    expect(taskIn(both)).toBe(taskIn(both, "written"));
    expect(taskIn(both)).toMatchObject({
      check: [{ expected: "1" }],
      choice: null,
      answer: "$x=1$",
    });
  });

  it("is options in a choice test when the task has both", () => {
    expect(taskIn(both, "choice")).toMatchObject({
      check: [],
      choice: { correct: ["C"] },
      answer: null,
    });
  });

  it("keeps the key a written task had before it got options", () => {
    expect(taskIn(both).keyRev).toBe("43de3a417d75");
  });

  it("gives an answer by option a key of its own", () => {
    expect(taskIn(both, "choice").keyRev).not.toBe(taskIn(both).keyRev);
  });

  it("grades an answer only in its own form", () => {
    expect(gradesOf("written", ["1"])).toEqual(["right"]);
    expect(gradesOf("written", ["C"])).not.toEqual(["right"]);
    expect(gradesOf("choice", ["C"])).toEqual(["right"]);
    expect(gradesOf("choice", ["B"])).toEqual(["wrong"]);
    expect(gradesOf("choice", ["1"])).toEqual(["unreadable"]);
  });

  it("renders each form apart from the other", async () => {
    expect(await renderParts(taskIn(both, "choice"))).toEqual([]);
    expect(await renderParts(taskIn(both))).toHaveLength(1);
    expect(await renderTask(both, "choice")).toMatchObject({
      parts: [],
      answerValues: ["C"],
      choice: { many: false },
    });
    expect(await renderTask(both)).toMatchObject({
      parts: [{ kind: "value" }],
      answerValues: ["1"],
      choice: null,
    });
  });

  it("is what analytics records", () => {
    expect(taskFacts("ftn-p1", both)).toMatchObject({
      key_rev: taskIn(both).keyRev,
      choice: undefined,
    });
    expect(taskFacts("ftn-p1", both, "choice")).toMatchObject({
      key_rev: taskIn(both, "choice").keyRev,
      choice: "one",
    });
  });
});

describe("servesTest", () => {
  it.each([
    [written, true, false],
    [chosen, true, true],
    [both, true, true],
  ])("puts %s in a written test: %s, in a choice test: %s", (id, ...serves) => {
    expect(
      answerForms.map((form) => servesTest(form, taskIn(id, form))),
    ).toEqual(serves);
  });
});
