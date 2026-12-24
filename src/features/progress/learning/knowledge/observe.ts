import { clamp } from "es-toolkit";
import { type Difficulty, difficulties } from "../types";
import { chanceOf, guessRate, slip, sureOf, withGuess } from "./estimates";
import type { LearningEvent } from "./events";
import {
  count,
  initialKnowledge,
  type Knowledge,
  learn,
  type Moment,
  ongoing,
  recordFirst,
} from "./knowledge";
import type { ExamProfile } from "./profile";

interface Sitting {
  test: boolean;
  hints: number;
  revealed: boolean;
  submitted: boolean;
  open?: { chance: number; difficulty: Difficulty };
}

const hintCredits = [1, 0.6, 0.35];

const weights = { hinted: 0.6, dontKnow: 0.8, reveal: 0.4, skip: 0.15 };

const fails = { reveal: 0.5, skip: 0.2 };

const retryCredit = 0.3;

const offset = { rate: 0.32, limit: 1.5, keep: 0.995 };

const hintedCredit = 0.5;

function calibrate(
  knowledge: Knowledge,
  { chance, difficulty }: NonNullable<Sitting["open"]>,
  correct: boolean,
) {
  const { offsets } = knowledge;
  for (const d of difficulties) offsets[d] *= offset.keep;
  offsets[difficulty] = clamp(
    offsets[difficulty] + offset.rate * (Number(correct) - chance),
    -offset.limit,
    offset.limit,
  );
}

function practise(
  knowledge: Knowledge,
  { task, topic, at }: Moment,
  { test }: Sitting,
) {
  topic.practicedAt = at;
  if (!ongoing(knowledge, at)) {
    knowledge.misses = 0;
    knowledge.run.fails = 0;
  }
  if (!test) knowledge.visit = { topic: task.topic, at };
}

function clearMisses(knowledge: Knowledge, topic: string) {
  knowledge.misses = 0;
  if (knowledge.run.topic === topic) knowledge.run.fails = 0;
}

function answer(
  knowledge: Knowledge,
  moment: Moment,
  sitting: Sitting,
  { outcomes, correct }: Extract<LearningEvent, { kind: "submit" }>,
) {
  const { task, topic } = moment;
  if (sitting.revealed || sitting.submitted) {
    if (correct && !sitting.revealed)
      count(moment, retryCredit * task.credit, 0);
    sitting.submitted = true;
    return;
  }
  sitting.submitted = true;
  practise(knowledge, moment, sitting);
  if (sitting.test) knowledge.visit = undefined;
  topic.answers += 1;
  if (outcomes.includes("dontKnow")) {
    knowledge.dontKnows += 1;
    learn(knowledge, moment, 0, weights.dontKnow, false);
    count(moment, 0, 1);
    recordFirst(knowledge, moment, 0, true);
    return;
  }
  const score = correct
    ? 1
    : outcomes.filter((o) => o === "right").length / outcomes.length;
  const hints = Math.min(sitting.hints, hintCredits.length - 1);
  const x = score * (hintCredits[hints] ?? 0);
  const choice = task.guess > 0;
  if (choice && score < 1 && hints === 0) knowledge.wrongChoices += 1;
  const sure = sureOf(knowledge, task, moment.at);
  const floor = task.guess * guessRate(knowledge);
  const known =
    choice && x > 0 ? (x * (1 - slip) * sure) / withGuess(sure, floor) : x;
  learn(knowledge, moment, x, hints ? weights.hinted : 1, true);
  count(moment, task.credit * known, 1 - x);
  recordFirst(
    knowledge,
    moment,
    hints ? Math.min(x, hintedCredit) : x,
    true,
    hints === 0 && correct,
  );
}

export const startFold = (profile: ExamProfile) => ({
  knowledge: initialKnowledge(profile),
  sittings: new Map<string, Sitting>(),
});

export function advance(
  { knowledge, sittings }: ReturnType<typeof startFold>,
  events: LearningEvent[],
) {
  for (const event of events) {
    const task = knowledge.profile.terms.get(event.taskId);
    const topic = task && knowledge.topics.get(task.topic);
    const type = task && topic?.types.get(task.type);
    if (!task || !topic || !type) continue;
    const moment = { task, topic, type, at: event.at, day: event.day };
    if (event.kind === "open") {
      knowledge.opened.add(event.taskId);
      const chance = chanceOf(knowledge, event.taskId, event.at);
      sittings.set(event.taskId, {
        test: event.test,
        hints: 0,
        revealed: false,
        submitted: false,
        open: event.test ? undefined : { chance, difficulty: task.difficulty },
      });
      continue;
    }
    const sitting = sittings.get(event.taskId);
    if (!sitting) continue;
    const { open } = sitting;
    sitting.open = undefined;
    const fresh = !sitting.submitted && !sitting.revealed;
    if (event.kind === "submit") {
      if (open) calibrate(knowledge, open, event.correct);
      topic.touched = true;
      answer(knowledge, moment, sitting, event);
      if (event.correct && !sitting.revealed)
        clearMisses(knowledge, task.topic);
    } else if (event.kind === "hint") {
      sitting.hints = Math.max(sitting.hints, event.n);
      topic.touched = true;
    } else if (event.kind === "reveal") {
      if (fresh) {
        learn(knowledge, moment, 0, weights.reveal, false);
        count(moment, 0, fails.reveal);
        practise(knowledge, moment, sitting);
        recordFirst(knowledge, moment, 0, false);
      }
      sitting.revealed = true;
      topic.touched = true;
    } else if (fresh) {
      learn(knowledge, moment, 0, weights.skip, false);
      count(moment, 0, fails.skip);
    }
  }
  return knowledge;
}
