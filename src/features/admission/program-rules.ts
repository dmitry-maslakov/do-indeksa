import { compact, isEqual, range, uniq } from "es-toolkit";
import { slugOf } from "@/lib/text";
import { type PlanItem, sharedSubjects } from "./shared-subjects";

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
  plan: PlanItem[];
  choice?: string;
  modulesFrom?: number;
  beforeModules?: string;
  modules: { name: string }[];
  similar: { program: string }[];
}

const anchors = ["admission", "subjects", "similar"];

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
  const ids = modules.map((m) => slugOf(m.name));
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
