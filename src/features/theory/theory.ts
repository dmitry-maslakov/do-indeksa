import "server-only";
import { allMethods, allTheories } from "content-collections";
import { sortBy } from "es-toolkit";
import { servesExam } from "@/features/catalog/exam-content";
import { examOf } from "@/features/catalog/exams";

export const theories = allTheories;

export const theoriesOf = (examId: string) =>
  examOf(examId).topics.flatMap((topic) => getTheory(examId, topic) ?? []);

export const getTheory = (examId: string, topic: string) =>
  allTheories.find((t) => t.topic === topic && servesExam(examId, t));

export const theoryMethods = sortBy(allMethods, ["order"]);

const methodsByTopic = Map.groupBy(theoryMethods, (m) => m.topic);

export const methodsOf = (examId: string, topic: string) =>
  methodsByTopic.get(topic)?.filter((m) => servesExam(examId, m)) ?? [];

export const getMethod = (examId: string, topic: string, slug: string) =>
  methodsOf(examId, topic).find((m) => m.slug === slug);
