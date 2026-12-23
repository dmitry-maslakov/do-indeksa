import { compact } from "es-toolkit";
import { type Ref, refsProblem } from "@/features/catalog/content-rules";

type Bound = { over: number } | { atLeast: number };
type Count = number | null | undefined;
const columns = ["budget", "self"] as const;

interface AdmissionRow {
  budget?: Count;
  self?: Count;
  tuition?: Count;
  foreignTuition?: number;
  cutoff?: { budget: number | null; self: number | null; missing?: string };
}

export interface AdmissionRecord {
  statistics?: string;
  scoring: {
    school: { min: number; max: number };
    exam: { min: number; max: number; factor?: number };
    sources?: Ref[];
  };
  thresholds: { budget: Bound; self: Bound; examMin?: number };
  wishes?: { also: Record<string, string[]> };
  schedule?: { exams: Record<string, unknown[]>; sources?: Ref[] };
  fees?: { foreignTuition?: number };
  programs: Record<string, AdmissionRow>;
}

export interface AdmissionContext {
  newest: boolean;
  programs: string[];
  exams: { id: string; points: number; test?: string }[];
  links: string[];
  years: number[];
  ownCutoffs: boolean;
}

const limitOf = (bound: Bound) =>
  "over" in bound ? bound.over : bound.atLeast;

const meets = (score: number, bound: Bound) =>
  "over" in bound ? score > bound.over : score >= bound.atLeast;

function missingProblem({ cutoff }: AdmissionRow, ownCutoffs: boolean) {
  const gap = cutoff?.budget === null || cutoff?.self === null;
  if (ownCutoffs && gap && !cutoff.missing)
    return "a null cutoff needs its reason in missing";
  if (cutoff?.missing && !gap) return "missing is the reason of a null cutoff";
  if (cutoff?.missing?.endsWith(".")) return "missing ends without a dot";
}

function rowProblem(
  row: AdmissionRow,
  admission: AdmissionRecord,
  ownCutoffs: boolean,
) {
  if ((row.budget === undefined) !== (row.self === undefined))
    return "budget and self come together";
  if (row.budget === undefined && !row.cutoff)
    return "a row has places or cutoffs";
  if (!row.cutoff !== !admission.statistics)
    return "a year has cutoffs exactly when it has statistics";
  if (admission.fees?.foreignTuition && row.foreignTuition)
    return "the foreign tuition is in fees or in the rows, not in both";
  const { school, exam } = admission.scoring;
  for (const column of columns) {
    const score = row.cutoff?.[column];
    if (score == null) continue;
    if (score > school.max + exam.max)
      return `the ${column} cutoff is above the total`;
    if (!meets(score, admission.thresholds[column]))
      return `the ${column} cutoff does not meet its threshold`;
  }
  return missingProblem(row, ownCutoffs);
}

function scoringProblem({ scoring, thresholds }: AdmissionRecord) {
  if (scoring.school.min > scoring.school.max)
    return "school points have min above max";
  if (scoring.exam.min > scoring.exam.max)
    return "exam points have min above max";
  const total = scoring.school.max + scoring.exam.max;
  const limits = compact([
    limitOf(thresholds.budget),
    limitOf(thresholds.self),
    thresholds.examMin,
  ]);
  if (limits.some((limit) => limit > total))
    return `a threshold is above ${total}`;
}

function examsProblem(
  { wishes, schedule }: AdmissionRecord,
  { exams }: AdmissionContext,
) {
  const ids = exams.map((e) => e.id);
  const also = Object.entries(wishes?.also ?? {});
  const named = [
    ...also.flatMap(([id, others]) => [id, ...others]),
    ...Object.keys(schedule?.exams ?? {}),
  ];
  const unknown = named.find((id) => !ids.includes(id));
  if (unknown) return `"${unknown}" is not an exam of the faculty`;
  const itself = also.find(([id, others]) => others.includes(id));
  if (itself) return `"${itself[0]}" lists itself`;
}

const sourcesProblem = (
  { scoring, schedule }: AdmissionRecord,
  context: AdmissionContext,
) =>
  refsProblem(
    [...(scoring.sources ?? []), ...(schedule?.sources ?? [])],
    context,
  );

function newestProblem(admission: AdmissionRecord, context: AdmissionContext) {
  const { wishes, schedule, fees } = admission;
  const missing = Object.entries({ wishes, schedule, fees }).find(
    ([, value]) => !value,
  )?.[0];
  if (missing) return `the newest year needs ${missing}`;
  const unfilled = context.programs.find((slug) => {
    const row = admission.programs[slug];
    return [row?.budget, row?.self, row?.tuition].includes(undefined);
  });
  if (unfilled)
    return `the newest year needs places and tuition of ${unfilled}`;
  const unscheduled = context.exams.find((e) => !schedule?.exams[e.id]);
  if (unscheduled) return `the newest year needs the date of ${unscheduled.id}`;
  const { max, factor = 1 } = admission.scoring.exam;
  const off = context.exams.find((e) => e.test && e.points * factor !== max);
  if (off) return `${off.id} gives ${off.points * factor} points, not ${max}`;
}

export function admissionProblem(
  admission: AdmissionRecord,
  context: AdmissionContext,
) {
  for (const [slug, row] of Object.entries(admission.programs)) {
    if (!context.programs.includes(slug)) return `unknown programme "${slug}"`;
    const problem = rowProblem(row, admission, context.ownCutoffs);
    if (problem) return `${slug}: ${problem}`;
  }
  return (
    scoringProblem(admission) ??
    examsProblem(admission, context) ??
    sourcesProblem(admission, context) ??
    (context.newest ? newestProblem(admission, context) : undefined)
  );
}
