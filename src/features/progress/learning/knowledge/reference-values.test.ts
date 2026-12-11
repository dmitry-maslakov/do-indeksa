import { maxBy } from "es-toolkit";
import { describe, expect, it } from "vitest";
import type { PartOutcome } from "@/db/columns";
import { dateIn } from "@/lib/dates";
import { topicScores } from "../../topic-progress";
import { topicStatus } from "../status/topic-status";
import { chanceOf, examChance, readinessOf } from "./estimates";
import type { LearningEvent } from "./events";
import { knowledgeOf } from "./observe";
import { type BankTask, examProfile } from "./profile";
import recorded from "./reference-values.json";
import { freshTasks, taskValue } from "./task-value";

type Row = [number, string, string, (boolean | number | PartOutcome[])?];

interface Check {
  now: number;
  chances: number[];
  pExam: number[];
  status: string[];
  readiness: number;
  repeats?: string[];
  top: string | null;
  value: number;
  topic: string;
}

interface Scenario {
  name: string;
  bank: keyof typeof recorded.banks;
  topics: string[];
  papers: string[][];
  dates: number[];
  watch: string[];
  events: Row[];
  checks: Check[];
}

const scenarios = recorded.scenarios as Scenario[];

const taskOf = ([id, topic, type, difficulty, options, many, parts]: (
  | string
  | number
  | boolean
)[]) => ({ id, topic, type, difficulty, options, many, parts }) as BankTask;

function eventOf([at, kind, taskId, extra]: Row): LearningEvent {
  const base = { at, taskId, day: dateIn(at) };
  if (kind === "open") return { ...base, kind, test: extra === true };
  if (kind === "hint") return { ...base, kind, n: Number(extra) };
  if (kind === "submit") {
    const outcomes = extra as PartOutcome[];
    return {
      ...base,
      kind,
      outcomes,
      correct: outcomes.every((o) => o === "right"),
    };
  }
  return { ...base, kind: kind as "reveal" | "skip" };
}

const close = (actual: number, expected: number) =>
  expect(Math.abs(actual - expected)).toBeLessThan(1e-6);

describe.each(scenarios)(
  "the exam gain engine on the $name log",
  (scenario) => {
    const profile = examProfile({
      ...scenario,
      tasks: recorded.banks[scenario.bank].map(taskOf),
    });
    const order = [...profile.tasks.keys()];
    const events = scenario.events.map(eventOf);

    it.each(scenario.checks)("gives the reference values at $now", (check) => {
      const { now } = check;
      const knowledge = knowledgeOf(
        profile,
        events.filter((e) => e.at <= now),
      );
      expect(scenario.watch.map((id) => chanceOf(knowledge, id, now))).toEqual(
        check.chances.map((chance) => expect.closeTo(chance, 6)),
      );
      scenario.topics.forEach((topic, i) => {
        close(examChance(knowledge, topic, now), check.pExam[i] ?? NaN);
        expect(topicStatus(knowledge, topic, now).state).toBe(check.status[i]);
      });
      close(readinessOf(knowledge, now), check.readiness);
      const offers = [
        ...freshTasks(knowledge).map((taskId) => ({ taskId, repeat: false })),
        ...(check.repeats ?? []).map((taskId) => ({ taskId, repeat: true })),
      ].toSorted((a, b) => order.indexOf(a.taskId) - order.indexOf(b.taskId));
      const values = offers.map((o) => ({
        ...o,
        value: taskValue(knowledge, o.taskId, o.repeat, now),
      }));
      const top = maxBy(values, (o) => o.value);
      expect(top?.taskId ?? null).toBe(check.top);
      close(top?.value ?? 0, check.value);
      expect(
        maxBy(
          [...topicScores(knowledge, offers, () => 0, now)],
          ([, s]) => s,
        )?.[0],
      ).toBe(check.topic);
    });
  },
);
