import { meanBy, sumBy } from "es-toolkit";
import { type Difficulty, difficultyOf } from "../types";

export interface BankTask {
  id: string;
  topic: string;
  type: string;
  difficulty: number;
  options: number;
  many: boolean;
  parts: number;
}

export interface ProfileInput {
  topics: string[];
  tasks: BankTask[];
  papers: string[][];
  dates: number[];
}

export interface TaskTerms {
  topic: string;
  type: string;
  difficulty: Difficulty;
  delta: number;
  guess: number;
  credit: number;
  minutes: number;
  group: string;
}

export interface ExamType {
  type: string;
  delta: number;
  weight: number;
}

export interface TopicProfile {
  weight: number;
  level: Difficulty;
  types: ExamType[];
}

export interface ExamProfile {
  tasks: Map<string, TaskTerms>;
  topics: Map<string, TopicProfile>;
  choice: boolean;
  guess: number;
  dates: number[];
}

export const labelDeltas: Record<Difficulty, number> = {
  1: -1.5,
  2: -0.5,
  3: 0.5,
  4: 1.5,
};

const partsPenalty = 0.3;

const credits: Record<Difficulty, number> = { 1: 0.5, 2: 0.75, 3: 1, 4: 1.2 };

const choiceMinutes: Record<Difficulty, number> = { 1: 3, 2: 4.5, 3: 6, 4: 8 };

const writtenMinutes: Record<Difficulty, number> = { 1: 5, 2: 8, 3: 12, 4: 16 };

const extraPartTime = 0.1;

const partsBuckets = 3;

const typicalDifficulty = 3;

const choiceExamShare = 0.5;

const paperPrior = 2;

const defaultGuess = 0.2;

function termsOf({ topic, type, options, many, ...task }: BankTask): TaskTerms {
  const difficulty = difficultyOf(task.difficulty);
  const parts = Math.max(task.parts, 1);
  const choice = options > 0;
  const guess = options > 1 ? 1 / (many ? 2 ** options - 1 : options) : 0;
  return {
    topic,
    type,
    difficulty,
    delta:
      labelDeltas[difficulty] + (choice ? 0 : partsPenalty * Math.log(parts)),
    guess,
    credit: credits[difficulty],
    minutes: choice
      ? choiceMinutes[difficulty]
      : writtenMinutes[difficulty] * (1 + extraPartTime * (parts - 1)),
    group: [
      topic,
      type,
      difficulty,
      Math.min(parts, partsBuckets),
      guess > 0,
    ].join(),
  };
}

const lowerMedian = (values: number[]) =>
  difficultyOf(
    values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) / 2)] ??
      typicalDifficulty,
  );

export function examProfile({
  topics,
  tasks,
  papers,
  dates,
}: ProfileInput): ExamProfile {
  const bank = new Map(
    tasks
      .filter((t) => topics.includes(t.topic))
      .map((t) => [t.id, termsOf(t)]),
  );
  const examTasks = papers.flat().flatMap((id) => bank.get(id) ?? []);
  const guesses = examTasks.filter((t) => t.guess > 0);
  const overall = examTasks.length
    ? meanBy(examTasks, (t) => t.delta)
    : labelDeltas[typicalDifficulty];
  const allDifficulties = examTasks.map((t) => t.difficulty);
  const total = examTasks.length + topics.length;
  const profileOf = (topic: string): TopicProfile => {
    const own = examTasks.filter((t) => t.topic === topic);
    const inBank = [...bank.values()].filter((t) => t.topic === topic);
    const byType = Map.groupBy(inBank, (t) => t.type);
    const types = [...byType].map(([type, group]) => {
      const seen = own.filter((t) => t.type === type);
      return {
        type,
        delta:
          (sumBy(seen, (t) => t.delta) + paperPrior * overall) /
          (seen.length + paperPrior),
        weight: seen.length + (paperPrior * group.length) / inBank.length,
      };
    });
    const sum = sumBy(types, (t) => t.weight);
    return {
      weight: (own.length + 1) / total,
      level: lowerMedian(
        own.length ? own.map((t) => t.difficulty) : allDifficulties,
      ),
      types: types.map((t) => ({ ...t, weight: t.weight / sum })),
    };
  };
  return {
    tasks: bank,
    topics: new Map(topics.map((topic) => [topic, profileOf(topic)])),
    choice:
      examTasks.length > 0 &&
      guesses.length / examTasks.length > choiceExamShare,
    guess: guesses.length ? meanBy(guesses, (t) => t.guess) : defaultGuess,
    dates: dates.toSorted((a, b) => a - b),
  };
}
