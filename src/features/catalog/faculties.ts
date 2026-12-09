import "server-only";
import { allExams, allFaculties } from "content-collections";
import { sortBy } from "es-toolkit";
import type { Locale } from "next-intl";
import { routing } from "@/i18n/routing";

const byId = new Map(allFaculties.map((f) => [f.id, f]));

export const faculties = sortBy(
  allFaculties.filter(({ id }) =>
    allExams.some((e) => e.open && e.faculty === id),
  ),
  ["order"],
);

export const getFaculty = (id: string) => faculties.find((f) => f.id === id);

export function facultyOf(id: string) {
  const faculty = byId.get(id);
  if (!faculty) throw new Error(`faculty ${id} is missing`);
  return faculty;
}

export function facultyNames(id: string, locale: Locale) {
  const { short, cityLocative, cityLabel, ...faculty } = facultyOf(id);
  const labels: Partial<Record<Locale, string>> = cityLabel ?? {};
  const city = labels[locale] ?? faculty.city;
  const inCity = locale === routing.defaultLocale ? cityLocative : city;
  return { faculty: short, city, inCity };
}
