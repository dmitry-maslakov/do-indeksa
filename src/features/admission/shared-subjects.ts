import { intersection, takeWhile } from "es-toolkit";

export interface PlanItem {
  years: number[];
  subjects?: string[];
  text?: string;
}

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
