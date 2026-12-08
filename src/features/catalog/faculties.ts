import "server-only";
import { allFaculties } from "content-collections";
import { sortBy } from "es-toolkit";
import type { Locale } from "next-intl";
import { routing } from "@/i18n/routing";

export const faculties = sortBy(allFaculties, ["order"]);

const byId = new Map(faculties.map((f) => [f.id, f]));

export const getFaculty = (id: string) => byId.get(id);

export function facultyOf(id: string) {
  const faculty = getFaculty(id);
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
