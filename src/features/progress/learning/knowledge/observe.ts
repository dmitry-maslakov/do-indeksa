import { clamp } from "es-toolkit";
import { type Difficulty, difficulties } from "../types";
import { chanceOf, guessRate, slip, withGuess } from "./estimates";
import type { LearningEvent } from "./events";
import {
  count,
  initialKnowledge,
  type Knowledge,
  learn,
  type Moment,
  ongoing,
  recordFirst,
  sureOf,
} from "./knowledge";
import type { ExamProfile } from "./profile";

interface Attempt {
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

const offset = { step: 0.08, scale: 4, limit: 1.5, keep: 0.995 };

const hintedCredit = 0.5;

function calibrate(
  knowledge: Knowledge,
  { chance, difficulty }: NonNullable<Attempt["open"]>,
  correct: boolean,
) {
  const { offsets } = knowledge;
  for (const d of difficulties) offsets[d] *= offset.keep;
  offsets[difficulty] = clamp(
    offsets[difficulty] +
      offset.step * offset.scale * (Number(correct) - chance),
    -offset.limit,
    offset.limit,
  );
}

function practise(
  knowledge: Knowledge,
  { task, topic, at }: Moment,
  { test }: Attempt,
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
  attempt: Attempt,
  { outcomes, correct }: Extract<LearningEvent, { kind: "submit" }>,
) {
  const { task, topic } = moment;
  if (attempt.revealed || attempt.submitted) {
    if (correct && !attempt.revealed)
      count(moment, retryCredit * task.credit, 0);
    attempt.submitted = true;
    return;
  }
  attempt.submitted = true;
  practise(knowledge, moment, attempt);
  if (attempt.test) knowledge.visit = undefined;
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
  const hints = Math.min(attempt.hints, hintCredits.length - 1);
  const x = score * (hintCredits[hints] ?? 0);
  const choice = task.guess > 0;
  if (choice && score < 1 && hints === 0) knowledge.wrongChoices += 1;
  const sure = sureOf(knowledge, moment);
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

export function knowledgeOf(profile: ExamProfile, events: LearningEvent[]) {
  const knowledge = initialKnowledge(profile);
  const attempts = new Map<string, Attempt>();
  for (const event of events) {
    const task = profile.terms.get(event.taskId);
    const topic = task && knowledge.topics.get(task.topic);
    const type = task && topic?.types.get(task.type);
    if (!task || !topic || !type) continue;
    const moment = { task, topic, type, at: event.at, day: event.day };
    if (event.kind === "open") {
      knowledge.opened.add(event.taskId);
      const chance = chanceOf(knowledge, event.taskId, event.at);
      attempts.set(event.taskId, {
        test: event.test,
        hints: 0,
        revealed: false,
        submitted: false,
        open: event.test ? undefined : { chance, difficulty: task.difficulty },
      });
      continue;
    }
    const attempt = attempts.get(event.taskId) ?? {
      test: false,
      hints: 0,
      revealed: false,
      submitted: false,
    };
    attempts.set(event.taskId, attempt);
    const { open } = attempt;
    attempt.open = undefined;
    const fresh = !attempt.submitted && !attempt.revealed;
    if (event.kind === "submit") {
      if (open) calibrate(knowledge, open, event.correct);
      topic.touched = true;
      answer(knowledge, moment, attempt, event);
      if (event.correct && !attempt.revealed)
        clearMisses(knowledge, task.topic);
    } else if (event.kind === "hint") {
      attempt.hints = Math.max(attempt.hints, event.n);
      topic.touched = true;
    } else if (event.kind === "reveal") {
      if (fresh) {
        learn(knowledge, moment, 0, weights.reveal, false);
        count(moment, 0, fails.reveal);
        practise(knowledge, moment, attempt);
        recordFirst(knowledge, moment, 0, false);
      }
      attempt.revealed = true;
      topic.touched = true;
    } else if (fresh) {
      learn(knowledge, moment, 0, weights.skip, false);
      count(moment, 0, fails.skip);
    }
  }
  return knowledge;
}
