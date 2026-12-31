import type { Task } from "content-collections";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { getTask, tasks } from "@/features/catalog/tasks";
import { routing } from "@/i18n/routing";
import en from "../../../../../../../../../../messages/en.json";
import ru from "../../../../../../../../../../messages/ru.json";
import sr from "../../../../../../../../../../messages/sr-Latn.json";
import { taskDescription, taskHeading, taskTitle } from "./task-metadata";

const messages = { "sr-Latn": sr, ru, en };

const metaIn = (locale: (typeof routing.locales)[number]) =>
  createTranslator({
    locale,
    messages: messages[locale],
  });

const fromExam = {
  ...getTask("eks-001"),
  source: "FTN prijemni 2019, zadatak 4",
} as Task;

const examId = "ftn-p1";

describe("task titles", () => {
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

  it.each([
    ["sr-Latn", ", 2. rok", "FTN prijemni 2019, 2. rok, zadatak 4: "],
    ["sr-Latn", ", 1. probni", "FTN prijemni 2019, 1. probni, zadatak 4: "],
    ["ru", ", 2. rok", "Вступительный FTN 2019, 2-й срок, задача 4: "],
    ["en", ", 1. probni", "FTN entrance exam 2019, mock 1, task 4: "],
  ] as const)(
    "name the round of the paper in %s: %s",
    (locale, round, start) => {
      const source = `FTN prijemni 2019${round}, zadatak 4`;
      const task = { ...fromExam, source };
      expect(
        taskTitle(examId, task, locale, metaIn(locale)).startsWith(start),
      ).toBe(true);
    },
  );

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
