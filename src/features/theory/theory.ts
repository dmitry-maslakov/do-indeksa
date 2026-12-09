import "server-only";
import { allMethods, allTheories, type Theory } from "content-collections";
import { memoize, sortBy } from "es-toolkit";
import { servesExam } from "@/features/catalog/exam-content";
import { examOf } from "@/features/catalog/exams";
import { keepSections } from "./blocks";

export const theories = allTheories;

function theoryIn(examId: string, theory: Theory): Theory {
  const sections = theory.sections.filter((s) => servesExam(examId, s));
  if (sections.length === theory.sections.length) return theory;
  const ids = sections.map((s) => s.id);
  return { ...theory, sections, content: keepSections(theory.content, ids) };
}

const byTopic = memoize(
  (examId: string) =>
    new Map(
      allTheories
        .filter((t) => servesExam(examId, t))
        .map((t) => [t.topic, theoryIn(examId, t)]),
    ),
);

export const getTheory = (examId: string, topic: string) =>
  byTopic(examId).get(topic);

export const theoriesOf = (examId: string) =>
  examOf(examId).topics.flatMap((topic) => getTheory(examId, topic) ?? []);

export const theoryMethods = sortBy(allMethods, ["order"]);

const methodsByTopic = Map.groupBy(theoryMethods, (m) => m.topic);

export const methodsOf = (examId: string, topic: string) =>
  methodsByTopic.get(topic)?.filter((m) => servesExam(examId, m)) ?? [];

export const getMethod = (examId: string, topic: string, slug: string) =>
  methodsOf(examId, topic).find((m) => m.slug === slug);
