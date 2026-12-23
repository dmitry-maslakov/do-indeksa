import { describe, expect, it } from "vitest";
import { type AnswerForm, answerForms } from "@/features/catalog/forms";
import { getTask } from "@/features/catalog/tasks";
import { answersOf, formsOf } from "./comparisons";

const written = () => "written" as const;

const html = (shown: unknown) =>
  shown && typeof shown === "object" && "html" in shown
    ? String(shown.html)
    : "";

describe("answersOf", () => {
  it("renders the given answer and the key", () => {
    const [part] =
      answersOf(written, ["eks-001"], [{ taskId: "eks-001", answers: ["3"] }])[
        "eks-001"
      ] ?? [];
    expect(html(part?.given)).toContain("<mn>3</mn>");
    expect(html(part?.key)).toContain("<mn>2</mn>");
  });

  it("writes the boxes of a list with commas, as the key is written", () => {
    const [part] =
      answersOf(
        written,
        ["log-001"],
        [{ taskId: "log-001", answers: ["4;\\sqrt{2}"] }],
      )["log-001"] ?? [];
    expect(html(part?.given)).toContain('<span class="mpunct">,</span>');
    expect(html(part?.given)).not.toContain('<span class="mpunct">;</span>');
  });

  it("writes tg, ctg and arctg typed with their keys", () => {
    const [part] =
      answersOf(
        written,
        ["eks-001"],
        [{ taskId: "eks-001", answers: ["\\tg x+\\ctg x+\\arctg2"] }],
      )["eks-001"] ?? [];
    expect(html(part?.given)).not.toContain("katex-error");
    const [, drawn = ""] = html(part?.given).split('aria-hidden="true">');
    expect(drawn.replace(/<[^>]+>/g, "")).toBe("tgx+ctgx+arctg2");
  });

  it("gives every part its key, with or without an answer", () => {
    const answers = answersOf(
      written,
      ["kb-003", "eks-001"],
      [{ taskId: "kb-003", answers: ["6", "", " "] }],
    );
    expect(answers["kb-003"]?.map((p) => Boolean(p.given))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(answers["eks-001"]).toHaveLength(1);
    expect(answers["eks-001"]?.[0]?.given).toBeUndefined();
  });

  it("keeps a yes/no part as yes or no", () => {
    const parts =
      answersOf(
        written,
        ["vek-002"],
        [{ taskId: "vek-002", answers: ["", "", "", "no"] }],
      )["vek-002"] ?? [];
    expect(parts[3]).toEqual({ key: { yesno: "yes" }, given: { yesno: "no" } });
  });

  it("skips an unknown task", () => {
    expect(answersOf(written, ["nema-takvog"], [])).toEqual({
      "nema-takvog": [],
    });
  });
});

describe("formsOf", () => {
  const both = "eks-002";
  const given = (form: AnswerForm, answer: string) => [
    {
      taskId: both,
      answers: [answer],
      keyRev: getTask(both, form)?.keyRev ?? "",
    },
  ];
  const shown = (test: AnswerForm, attempts: ReturnType<typeof given>) =>
    answersOf(formsOf(test, attempts), [both], attempts)[both];

  it.each(answerForms)("shows an option as an option, in a %s test", (test) => {
    expect(shown(test, given("choice", "B"))).toEqual([
      { key: { letters: ["C"] }, given: { letters: ["B"] } },
    ]);
  });

  it.each(answerForms)("shows a formula as a formula, in a %s test", (test) => {
    const [part] = shown(test, given("written", "x^2")) ?? [];
    expect(html(part?.given)).toContain('class="katex"');
  });

  it("shows a task left blank or answered to an older key as the test does", () => {
    const old = given("written", "").map((a) => ({ ...a, keyRev: "old" }));
    for (const attempts of [[], old]) {
      expect(shown("choice", attempts)).toEqual([{ key: { letters: ["C"] } }]);
      expect(html(shown("written", attempts)?.[0]?.key)).toContain("1");
    }
  });
});
