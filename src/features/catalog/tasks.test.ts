import type { Task } from "content-collections";
import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { routing } from "@/i18n/routing";
import { renderMarkdown } from "@/lib/markdown";
import en from "../../../messages/en.json";
import ru from "../../../messages/ru.json";
import sr from "../../../messages/sr-Latn.json";
import {
  bankOf,
  getTask,
  renderChoice,
  renderParts,
  renderStatement,
  renderTask,
  sourceIn,
  summarize,
  taskDescription,
  taskHeading,
  taskIdSchema,
  tasks,
  taskTitle,
} from "./tasks";

vi.mock("@/lib/markdown", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/markdown")>();
  return { ...actual, renderMarkdown: vi.fn(actual.renderMarkdown) };
});

const messages = { "sr-Latn": sr, ru, en };

const metaIn = (locale: (typeof routing.locales)[number]) =>
  createTranslator({
    locale,
    messages: messages[locale],
    namespace: "Metadata",
  });

const fromExam = {
  ...getTask("eks-001"),
  source: "FTN prijemni 2019, zadatak 4",
} as Task;

const byId = (pick: (t: (typeof tasks)[number]) => string) =>
  Object.fromEntries(tasks.map((t) => [t.id, pick(t)]));

const examId = "ftn-p1";

const { idsByTopic } = bankOf(examId);

describe("task index", () => {
  it("finds every task by id", () => {
    for (const task of tasks) expect(getTask(task.id)).toBe(task);
    expect(getTask("nema-takvog")).toBeUndefined();
  });

  it("accepts only known task ids", () => {
    for (const task of tasks) {
      expect(taskIdSchema.safeParse(task.id).success).toBe(true);
    }
    expect(taskIdSchema.safeParse("nema-takvog").success).toBe(false);
    expect(taskIdSchema.safeParse(1).success).toBe(false);
  });

  it("groups task ids by topic", () => {
    for (const [topic, ids] of idsByTopic) {
      for (const id of ids) expect(getTask(id)?.topic).toBe(topic);
    }
    expect([...idsByTopic.values()].flat().sort()).toEqual(
      tasks.map((t) => t.id).sort(),
    );
  });
});

describe("task statements", () => {
  it("render once and then come from the cache", async () => {
    for (const task of tasks.slice(0, 3)) {
      vi.mocked(renderMarkdown).mockClear();
      const html = await renderStatement(task);
      expect(html).toMatch(/^</);
      expect(await renderStatement(task)).toBe(html);
      expect(renderMarkdown).toHaveBeenCalledTimes(1);
    }
  });
});

describe("rendered tasks", () => {
  it("fill the answer fields with what the checks expect", async () => {
    expect((await renderTask("eks-001"))?.answerValues).toEqual(["2"]);
    expect((await renderTask("eks-003"))?.answerValues).toEqual([
      "(-\\infty;0)\\cup(2;+\\infty)",
    ]);
  });

  it("build the result from the checks when the task has no answer text", async () => {
    const result = (await renderTask("eks-003"))?.answer ?? "";
    expect(result.replace(/<[^>]+>/g, "")).toContain("(−∞,0)∪(2,+∞)");
  });
});

describe("rendered options", () => {
  it("name every formula and differ from each other", async () => {
    for (const task of tasks) {
      const { options = [] } = (await renderChoice(task)) ?? {};
      const texts = options.map((html) =>
        html
          .replace(/<math aria-label="([^"]+)".*?<\/math>/gs, "$1")
          .replace(/<[^>]+>/g, ""),
      );
      expect(new Set(texts).size, task.id).toBe(options.length);
      for (const [i, text] of texts.entries()) {
        expect(options[i], task.id).not.toMatch(/<math (?!aria-label)/);
        expect(text, task.id).not.toMatch(/\\|^\s*$/);
      }
    }
  });

  it("keep their labels when the statement has the same source", async () => {
    const task = getTask("eks-001") as Task;
    const options = ["$1$", "$2$"];
    const statement = await renderStatement({ ...task, text: "$1$" });
    const rendered = await renderChoice({
      ...task,
      choice: { many: false, options, correct: ["A"] },
    });
    expect(statement).not.toContain("<math aria-label");
    expect(rendered?.options[0]).toContain("<math aria-label");
  });
});

describe("part symbols", () => {
  const symbolsOf = async (id: string) =>
    (await renderParts(getTask(id) as Task)).map((part) => part.symbols);

  it("are the keys the topic names, the same for each part", async () => {
    const trigonometry = [
      "pi",
      "fraction",
      "sqrt",
      "sin",
      "cos",
      "tg",
      "ctg",
      "arcsin",
      "arccos",
      "arctg",
      "degree",
    ];
    expect(await symbolsOf("trig-001")).toEqual([trigonometry, trigonometry]);
    expect(await symbolsOf("kv-002")).toEqual(
      Array(3).fill(["sqrt", "fraction", "power"]),
    );
  });
});

describe("task titles", () => {
  it("take the first sentence of the statement", () => {
    expect(byId((t) => t.headline)).toMatchObject({
      "eks-001": "Rešiti jednačinu 4^x - 3·2^x - 4 = 0",
      "fun-002": "Data je funkcija f(x) = (x^2+2)/(x+1)",
      "kb-003": "Dat je kompleksan broj",
      "komb-002":
        "Od cifara skupa {0,1,2,3,4,5} obrazuju se četvorocifreni brojevi sa različitim ciframa (cifre se u broju ne ponavljaju)",
      "kv-002":
        "Data je jednačina x^2 - mx + 3 = 0, m ∈ ℝ, sa korenima x_1,x_2",
      "plan-001": "Razlika dijagonala romba je 14 cm, a stranica je 13 cm",
      "ster-001":
        "Data je kocka kod koje je površina (brojno) jednaka zapremini",
      "trig-001":
        "Naći sva rešenja jednačine tg^2 x - 3 tg x + 2 = 0, koja pripadaju intervalu [0, π), i posebno ona od njih koja leže u (π/3, π/2)",
    });
  });

  it("name the topic and the task's number in it", () => {
    const meta = metaIn("sr-Latn");
    expect(taskTitle(examId, getTask("log-001") as Task, "sr-Latn", meta)).toBe(
      "Logaritmi, zadatak 1: Rešiti jednačinu log_2 x + log_x 2 = 5/2",
    );
    expect(
      taskTitle(examId, getTask("eks-003") as Task, "en", metaIn("en")),
    ).toMatch(/^Exponential equations and inequalities, task 3: /);
  });

  it("name the year and the position of an exam task", () => {
    expect(taskTitle(examId, fromExam, "sr-Latn", metaIn("sr-Latn"))).toBe(
      "FTN prijemni 2019, zadatak 4: Eksponencijalne jednačine i nejednačine",
    );
  });

  it("name the exam as the source does", () => {
    const source = "FTN P3 prijemni 2019, zadatak 4";
    expect(
      taskHeading(
        examId,
        { ...fromExam, source },
        "sr-Latn",
        metaIn("sr-Latn"),
      ),
    ).toMatch(/^FTN P3 prijemni 2019, zadatak 4: /);
  });

  it("cut the statement and the heading keeps it whole", () => {
    const task = getTask("ster-001") as Task;
    const meta = metaIn("sr-Latn");
    const place = "Stereometrija, zadatak 1: ";
    const long = { ...task, headline: `${"reč ".repeat(20)}kraj` };
    expect(taskHeading(examId, long, "sr-Latn", meta)).toBe(
      `${place}${long.headline}`,
    );
    expect(taskTitle(examId, long, "sr-Latn", meta)).toBe(
      `${place}${"reč ".repeat(16)}reč…`,
    );
  });

  it.each(routing.locales)("are short and unique in %s", (locale) => {
    const meta = metaIn(locale);
    const titles = tasks.map((t) => taskTitle(examId, t, locale, meta));
    for (const title of titles) {
      const subject = title.slice(title.indexOf(": ") + 2);
      expect(subject.length).toBeLessThanOrEqual(70);
      expect(title).not.toMatch(/[\\$]/);
    }
    expect(new Set(titles).size).toBe(tasks.length);
  });
});

describe("task descriptions", () => {
  it("put the task's place before the statement", () => {
    expect(
      taskDescription(
        examId,
        getTask("log-001") as Task,
        "matematike",
        "sr-Latn",
        metaIn("sr-Latn"),
      ),
    ).toBe(
      "Logaritmi, zadatak 1 za prijemni iz matematike. Rešiti jednačinu log_2 x + log_x 2 = 5/2. Sa nagoveštajima i rešenjem.",
    );
  });

  it("name the exam of an exam task without more words", () => {
    const task = {
      ...getTask("log-001"),
      source: "FTN prijemni 2025, zadatak 3",
    } as Task;
    expect(
      taskDescription(examId, task, "matematike", "sr-Latn", metaIn("sr-Latn")),
    ).toBe(
      "FTN prijemni 2025, zadatak 3. Rešiti jednačinu log_2 x + log_x 2 = 5/2. Sa nagoveštajima i rešenjem.",
    );
  });

  it.each(routing.locales)("are short and unique in %s", (locale) => {
    const meta = metaIn(locale);
    const descriptions = tasks.map((t) =>
      taskDescription(examId, t, "matematike", locale, meta),
    );
    for (const description of descriptions) {
      expect(description.length).toBeLessThanOrEqual(160);
    }
    expect(new Set(descriptions).size).toBe(tasks.length);
  });
});

describe("task numbers", () => {
  const taskOn = (topic: string) => ({ id: "t", topic, difficulty: 2 }) as Task;

  it("take the exam position of the topic", () => {
    expect(summarize(examId, taskOn("logarithms")).number).toBe(3);
  });

  it("are missing for topics outside the exam", () => {
    expect(summarize(examId, taskOn("sequences")).number).toBeNull();
  });
});

describe("past papers", () => {
  it("name their exam in another one of the faculty", () => {
    expect(sourceIn(examId, fromExam)).toEqual({
      faculty: "own",
      year: 2019,
      position: 4,
    });
    expect(sourceIn("ftn-p3", fromExam)?.faculty).toBe("FTN P1");
    const source = "FTN P3 prijemni 2019, zadatak 4";
    expect(sourceIn("ftn-p3", { source })?.faculty).toBe("own");
    expect(sourceIn(examId, { source })?.faculty).toBe("FTN P3");
  });

  it("name their faculty in an exam of another one", () => {
    const source = "ETF prijemni 2019, zadatak 4";
    expect(sourceIn(examId, { source })?.faculty).toBe("ETF");
    expect(sourceIn(examId, { source: "Do indeksa" })).toBeNull();
  });
});
