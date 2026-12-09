import {
  compact,
  intersection,
  isEqual,
  range,
  takeWhile,
  uniq,
} from "es-toolkit";
import { type Ref, refsProblem } from "@/features/catalog/content-rules";
import { slugOf } from "@/lib/text";

export interface ProgramRecord {
  slug: string;
  content: string;
  name: string;
  short?: string;
  aliases: string[];
  level: "academic" | "applied";
  years: number;
  espb?: number;
  exam: string;
  otherExams: string[];
  links: { plan?: object };
  checked?: string;
  degree?: object;
  department?: string;
  jointDepartments?: number;
  plan: { years: number[]; subjects?: string[]; text?: string }[];
  choice?: string;
  modulesFrom?: number;
  beforeModules?: string;
  modules: { name: string }[];
  similar: { program: string }[];
}

type PlanItem = ProgramRecord["plan"][number];

const comparedYears = 2;

const lastYear = (item: PlanItem) => Math.max(...item.years);

const leadingLists = (plan: PlanItem[]) =>
  takeWhile(
    plan,
    (item) => Boolean(item.subjects) && lastYear(item) <= comparedYears,
  );

const coveredYears = (plan: PlanItem[]) =>
  Math.max(0, ...leadingLists(plan).map(lastYear));

const subjectsUpTo = (plan: PlanItem[], years: number) =>
  leadingLists(plan)
    .filter((item) => lastYear(item) <= years)
    .flatMap((item) => item.subjects ?? []);

export function sharedSubjects(own: PlanItem[], other: PlanItem[]) {
  const years = Math.min(coveredYears(own), coveredYears(other));
  const mine = subjectsUpTo(own, years);
  return {
    years,
    shared: intersection(mine, subjectsUpTo(other, years)).length,
    total: mine.length,
  };
}

export const moduleIdsOf = (modules: { name: string }[]) =>
  modules.map((m) => slugOf(m.name));

const anchors = ["upis", "predmeti", "slicni"];

const tagsOf = (p: Pick<ProgramRecord, "short" | "aliases">) =>
  compact([p.short, ...p.aliases]);

function checkedProblem(program: ProgramRecord) {
  const missing = Object.entries({
    "the intro (text after the frontmatter)": program.content.trim(),
    espb: program.espb,
    degree: program.degree,
    plan: program.plan.length,
    choice: program.choice,
    "links.plan": program.links.plan,
  }).find(([, value]) => !value)?.[0];
  if (missing) return `a checked programme needs ${missing}`;
}

function planProblem({ plan, years }: ProgramRecord) {
  if (plan.some((item) => !item.subjects === !item.text))
    return "a plan item has either subjects or text";
  if (
    plan.length > 0 &&
    !isEqual(
      plan.flatMap((item) => item.years),
      range(1, years + 1),
    )
  )
    return `the plan covers years 1 to ${years} once, in order`;
}

function modulesProblem({
  modules,
  modulesFrom,
  beforeModules,
  years,
}: ProgramRecord) {
  if (modules.length > 0 !== (modulesFrom !== undefined))
    return "modules and modulesFrom come together";
  if (beforeModules && !modulesFrom) return "beforeModules needs modules";
  if (modulesFrom !== undefined && (modulesFrom < 2 || modulesFrom > years))
    return `modulesFrom is between 2 and ${years}`;
  const ids = moduleIdsOf(modules);
  const twin = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twin) return `two modules have the id "${twin}"`;
  const taken = ids.find((id) => anchors.includes(id));
  if (taken) return `"${taken}" cannot be a module id`;
}

function similarProblem(program: ProgramRecord, others: ProgramRecord[]) {
  const slugs = program.similar.map((s) => s.program);
  const twin = slugs.find((slug, i) => slugs.indexOf(slug) !== i);
  if (twin) return `"${twin}" is listed twice in similar`;
  if (slugs.includes(program.slug))
    return "a programme is not similar to itself";
  for (const slug of slugs) {
    const other = others.find((p) => p.slug === slug);
    if (!other)
      return `similar names "${slug}", not a programme of the faculty`;
    if (sharedSubjects(program.plan, other.plan).total === 0)
      return `"${slug}" has nothing to compare in the first years`;
  }
}

export function programProblem(
  program: ProgramRecord,
  siblings: ProgramRecord[],
) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(program.slug))
    return "a programme file name is lower-case words joined by dashes";
  if (program.checked) {
    const problem = checkedProblem(program);
    if (problem) return problem;
  }
  const exams = [program.exam, ...program.otherExams];
  if (uniq(exams).length < exams.length) return "an exam is listed twice";
  const plan = planProblem(program) ?? modulesProblem(program);
  if (plan) return plan;
  const others = siblings.filter((p) => p.slug !== program.slug);
  if (others.some((p) => p.name === program.name))
    return `another programme is named "${program.name}"`;
  const tags = tagsOf(program);
  const taken = others.flatMap(tagsOf);
  const repeated = tags.find(
    (tag, i) => tags.indexOf(tag) !== i || taken.includes(tag),
  );
  if (repeated) return `"${repeated}" names another programme`;
  if (program.level === "applied" ? program.years > 3 : program.years < 4)
    return `${program.level} studies do not last ${program.years} years`;
  if (program.jointDepartments && !program.department)
    return "jointDepartments needs the home department";
  return similarProblem(program, others);
}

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
  exams: { id: string; points: number; tests: string[] }[];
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
    return row?.budget == null || row.self == null || row.tuition == null;
  });
  if (unfilled)
    return `the newest year needs places and tuition of ${unfilled}`;
  const unscheduled = context.exams.find((e) => !schedule?.exams[e.id]);
  if (unscheduled) return `the newest year needs the date of ${unscheduled.id}`;
  const { max, factor = 1 } = admission.scoring.exam;
  const off = context.exams.find(
    (e) => e.tests.length > 0 && e.points * factor !== max,
  );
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
