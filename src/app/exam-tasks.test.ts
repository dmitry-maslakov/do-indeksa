import type { Task } from "content-collections";
import { NextRequest } from "next/server";
import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { loadQueue, nextTasks, similarTask } from "@/features/bank/queue/queue";
import { searchBank } from "@/features/bank/search";
import { canonicalHref } from "@/features/catalog/exams";
import {
  bankOf,
  getTask,
  taskHref,
  taskIn,
  taskTitle,
} from "@/features/catalog/tasks";
import {
  getMethod,
  getTheory,
  methodsOf,
  theoriesOf,
} from "@/features/theory/theory";
import {
  composeTaskIds,
  swapIds,
} from "@/features/variants/custom/compose-set";
import { tasksFor } from "@/features/variants/variants";
import proxy from "@/proxy";
import { noId } from "@/server/profile";
import messages from "../../messages/sr-Latn.json";
import { generateStaticParams as methodPagesOf } from "./[locale]/(app)/[faculty]/[exam]/(read)/theory/[topic]/methods/[method]/page";
import { generateStaticParams as methodListsOf } from "./[locale]/(app)/[faculty]/[exam]/(read)/theory/[topic]/methods/page";
import { generateStaticParams as theoryPagesOf } from "./[locale]/(app)/[faculty]/[exam]/(read)/theory/[topic]/page";
import TopicPageOf, {
  generateStaticParams as topicPagesOf,
} from "./[locale]/(app)/[faculty]/[exam]/(site)/bank/topic/[topic]/[page]/page";
import TopicPage, {
  generateStaticParams as topicsOf,
} from "./[locale]/(app)/[faculty]/[exam]/(site)/bank/topic/[topic]/page";
import sitemap, { generateSitemaps } from "./sitemap";

const first = "ftn-p1";
const second = "ftn-p2";
const third = "ftn-p4";
const topic = "exponential-equations";

vi.mock("content-collections", async (importOriginal) => {
  const content = await importOriginal<typeof import("content-collections")>();
  const p1 = content.allExams.find((e) => e.id === "ftn-p1");
  const exam = (segment: string, order: number) => ({
    ...p1,
    id: `ftn-${segment}`,
    segment,
    path: `/ftn/${segment}`,
    order,
    topics: ["exponential-equations", "logarithms"],
  });
  const examsOf: Record<string, string[]> = {
    "eks-001": ["ftn-p1"],
    "eks-002": ["ftn-p2"],
    "log-001": ["ftn-p2"],
    "log-002": ["ftn-p2", "ftn-p3"],
  };
  const methodExams: Record<string, string[]> = {
    "same-base": ["ftn-p1"],
    substitution: ["ftn-p1", "ftn-p2"],
  };
  const inTheory = <T>(item: T) => ({ ...item, exams: ["ftn-p1", "ftn-p2"] });
  const marked = <T extends { id: string }>(item: T) => ({
    ...item,
    exams: examsOf[item.id],
  });
  const method = <T extends { slug: string }>(item: T) => ({
    ...item,
    exams: methodExams[item.slug],
  });
  return {
    ...content,
    allExams: [
      exam("p1", 1),
      exam("p2", 2),
      exam("p4", 4),
      { ...exam("p3", 0), open: false },
    ],
    allTasks: content.allTasks.map((task) => ({
      ...marked(task),
      type: task.id === "eks-002" ? "own-type" : task.type,
    })),
    allTaskIds: content.allTaskIds.map(marked),
    allTheories: content.allTheories.map((theory) => ({
      ...inTheory(theory),
      sections: theory.sections.map((section) =>
        section.id === "grafik" ? { ...section, exams: ["ftn-p1"] } : section,
      ),
    })),
    allTheoryIds: content.allTheoryIds.map(inTheory),
    allMethods: content.allMethods.map(method),
    allMethodSlugs: content.allMethodSlugs.map(method),
  };
});

vi.mock("@/features/progress/attempt-log", () => ({
  getTaskLogs: async () => [],
  getActivity: async () => [],
}));

vi.mock("next-intl/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl/server")>()),
  getLocale: async () => "sr-Latn",
}));

vi.mock("@/server/db", () => ({ db: {} }));

vi.mock("@/server/profile", () => ({ noId: "nobody" }));

const ids = (list: { id: string }[]) => list.map((t) => t.id).sort();

const found = async (path: string) => {
  const url = new URL(path, "https://doindeksa.rs");
  const response = await proxy(new NextRequest(url));
  return !response.headers.get("x-middleware-rewrite")?.endsWith("/404");
};

describe("a task that names its exams", () => {
  it("is in the bank of those exams only", () => {
    expect(ids(searchBank(first, {}))).toEqual(["eks-001", "eks-003"]);
    expect(ids(searchBank(second, {}))).toEqual([
      "eks-002",
      "eks-003",
      "log-001",
      "log-002",
    ]);
    expect(searchBank(first, { q: "eks-002" })).toEqual([]);
    expect(searchBank(first, { topic: "logarithms" })).toEqual([]);
  });

  it("gives its type to those exams only", () => {
    const typesIn = (examId: string) => bankOf(examId).typesByTopic.get(topic);
    expect(typesIn(first)).not.toContain("own-type");
    expect(typesIn(second)).toContain("own-type");
  });

  it("is queued and suggested in those exams only", async () => {
    const starts = await nextTasks(noId, first);
    expect([...starts.keys()]).toEqual([topic]);
    const { upcoming } = await loadQueue({
      examId: first,
      profileId: noId,
      topic,
      current: "eks-001",
    });
    expect(ids(upcoming)).toEqual(["eks-003"]);
    expect(await similarTask(noId, first, "eks-002")).toMatch(/eks-00[13]/);
    expect(await similarTask(noId, first, "log-001")).toBeUndefined();
  });

  it("is in composed tests of those exams only", () => {
    const compose = (examId: string) =>
      composeTaskIds(
        examId,
        { mode: "topics", topics: [topic, "logarithms"] },
        "s",
      ).ids.sort();
    expect(compose(first)).toEqual(["eks-001", "eks-003"]);
    expect(compose(second)).toEqual([
      "eks-002",
      "eks-003",
      "log-001",
      "log-002",
    ]);
    expect(swapIds(first, ["eks-001"])).toEqual([["eks-003"]]);
    expect(swapIds(second, ["eks-003"])).toEqual([["eks-002"]]);
  });

  it("has a page in those exams only", async () => {
    expect(taskIn(first, "eks-002")).toBeUndefined();
    expect(taskIn(second, "eks-002")).toBe(getTask("eks-002"));
    expect(await found("/ftn/p1/bank/eks-001")).toBe(true);
    expect(await found("/ftn/p1/bank/eks-002")).toBe(false);
    expect(await found("/ru/ftn/p1/bank/eks-002")).toBe(false);
    expect(await found("/ftn/p2/bank/eks-002")).toBe(true);
    expect(await found("/ftn/p2/bank/eks-003")).toBe(true);
  });

  it("makes a topic list only where the exam has a task of the topic", async () => {
    expect(await found("/ftn/p1/bank/topic/exponential-equations")).toBe(true);
    expect(await found("/ftn/p1/bank/topic/logarithms")).toBe(false);
    expect(await found("/ftn/p1/bank/topic/logarithms/2")).toBe(false);
    expect(await found("/ftn/p1/bank?topic=logarithms")).toBe(false);
    expect(await found("/ftn/p2/bank/topic/logarithms")).toBe(true);
  });

  it("answers 404 for a topic list without tasks, also without the proxy", async () => {
    const at = (exam: string, topic: string) => ({
      locale: "sr-Latn",
      faculty: "ftn",
      exam,
      topic,
    });
    const props = <T>(params: T) => ({
      params: Promise.resolve(params),
      searchParams: Promise.resolve({}),
    });
    const list = (exam: string, topic: string) =>
      TopicPage(props(at(exam, topic)));
    const missing = { digest: expect.stringContaining("404") };
    await expect(list("p1", "logarithms")).rejects.toMatchObject(missing);
    await expect(list("p2", "logarithms")).resolves.toBeDefined();
    await expect(
      TopicPageOf(props({ ...at("p1", "logarithms"), page: "2" })),
    ).rejects.toMatchObject(missing);
  });

  it("prerenders topic lists only where the exam has a task of the topic", () => {
    const topicsIn = (
      pagesOf: typeof topicsOf | typeof topicPagesOf,
      exam: string,
    ) =>
      pagesOf({ params: { locale: "sr-Latn", faculty: "ftn", exam } }).map(
        (page) => page.topic,
      );
    for (const pagesOf of [topicsOf, topicPagesOf]) {
      expect(topicsIn(pagesOf, "p1")).toContain(topic);
      expect(topicsIn(pagesOf, "p1")).not.toContain("logarithms");
      expect(topicsIn(pagesOf, "p2")).toContain("logarithms");
    }
  });

  it("is numbered among the tasks of the exam", () => {
    const meta = createTranslator({
      locale: "sr-Latn",
      messages,
      namespace: "Metadata",
    });
    const titleIn = (examId: string) =>
      taskTitle(examId, getTask("eks-003") as Task, "sr-Latn", meta);
    expect(titleIn(third)).toMatch(/, zadatak 1:/);
    expect(titleIn(first)).toMatch(/, zadatak 2:/);
  });

  it("is shown in the review of a test of another exam", async () => {
    const shown = await tasksFor(first, ["log-001", "eks-001"], "sr-Latn");
    expect(shown.map((t) => t.taskId)).toEqual(["log-001", "eks-001"]);
    expect(taskHref(first, "eks-001")).toBe("/ftn/p1/bank/eks-001");
    expect(taskHref(first, "log-001")).toBe("/ftn/p2/bank/log-001");
  });

  it("has its canonical address in the first open exam that has it", () => {
    const canonical = (id: string) =>
      canonicalHref(getTask(id) ?? { topic }, `/bank/${id}`);
    expect(canonical("eks-003")).toBe("/ftn/p1/bank/eks-003");
    expect(canonical("log-002")).toBe("/ftn/p2/bank/log-002");
  });
});

describe("theory that names its exams", () => {
  it("is in the lists of those exams only", () => {
    expect(theoriesOf(second).map((t) => t.topic)).toEqual([topic]);
    expect(theoriesOf(third)).toEqual([]);
    const slugs = (examId: string) =>
      methodsOf(examId, topic).map((m) => m.slug);
    expect(slugs(first)).toContain("same-base");
    expect(slugs(second)).toEqual(
      slugs(first).filter((slug) => slug !== "same-base"),
    );
    expect(getMethod(second, topic, "same-base")).toBeUndefined();
  });

  it("keeps a section for the exams of the section", () => {
    const titles = (examId: string) =>
      getTheory(examId, topic)?.sections.map((s) => s.title);
    expect(titles(first)).toEqual(["Osnovni pojmovi", "Grafik"]);
    expect(titles(second)).toEqual(["Osnovni pojmovi"]);
    expect(getTheory(first, topic)?.content).toContain("## Grafik");
    expect(getTheory(second, topic)?.content).toContain("## Osnovni pojmovi");
    expect(getTheory(second, topic)?.content).not.toContain("## Grafik");
  });

  it("has a page in those exams only", async () => {
    const methods = `theory/${topic}/methods`;
    expect(await found(`/ftn/p1/${methods}/same-base`)).toBe(true);
    expect(await found(`/ftn/p2/${methods}/same-base`)).toBe(false);
    expect(await found(`/ftn/p2/${methods}/substitution`)).toBe(true);
    expect(await found(`/ftn/p2/${methods}`)).toBe(true);
    expect(await found(`/ftn/p4/${methods}`)).toBe(false);
    expect(await found(`/ftn/p4/${methods}/substitution`)).toBe(false);
    expect(await found(`/ftn/p4/theory/${topic}`)).toBe(false);
  });

  it("prerenders the pages of the exam, or one when it has none", () => {
    const at = (exam: string) => ({
      params: { locale: "sr-Latn", faculty: "ftn", exam },
    });
    const methods = (exam: string) =>
      methodPagesOf(at(exam)).map((page) => page.method);
    expect(methods("p1")).toContain("same-base");
    expect(methods("p2")).toContain("substitution");
    expect(methods("p2")).not.toContain("same-base");
    for (const pagesOf of [theoryPagesOf, methodListsOf, methodPagesOf]) {
      expect(pagesOf(at("p1"))[0]).toMatchObject({ topic });
      expect(pagesOf(at("p4"))).toHaveLength(1);
    }
  });
});

describe("the sitemap", () => {
  it("has a page once, in the first open exam that has it", async () => {
    const parts = await Promise.all(
      (await generateSitemaps()).map(({ id }) =>
        sitemap({ id: Promise.resolve(String(id)) }),
      ),
    );
    const paths = parts.flat().map((entry) => new URL(entry.url).pathname);
    const pages = (pattern: RegExp) =>
      paths.filter((p) => pattern.test(p)).sort();
    expect(pages(/\/bank\/(eks|log)-/)).toEqual([
      "/ftn/p1/bank/eks-001",
      "/ftn/p1/bank/eks-003",
      "/ftn/p2/bank/eks-002",
      "/ftn/p2/bank/log-001",
      "/ftn/p2/bank/log-002",
    ]);
    expect(pages(/same-base$/)).toEqual([
      `/ftn/p1/theory/${topic}/methods/same-base`,
    ]);
  });
});
