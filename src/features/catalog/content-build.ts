import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Context } from "@content-collections/core";
import { z } from "zod";
import { markdownCheck } from "@/lib/markdown-check";

export const root = process.env.CONTENT_DIR ?? "content";

export const year = z.number().int().min(2000).max(2100);
export const isoDate = z.iso.date();
export const md = z.string().min(1);
export const link = z.strictObject({ title: z.string().min(1), url: z.url() });
export const linkKey = z.string().regex(/^[a-z][a-zA-Z]*$/);
export const ref = z.union([
  z.strictObject({ cycle: year, section: z.string().min(1).optional() }),
  z.strictObject({ link: linkKey }),
]);

const checkText = markdownCheck();
export const renders = (
  cache: Context["cache"],
  sources: string[],
  origin: string,
  check = checkText,
) => cache(sources, (list) => check(list, origin));

export const pairOf = (path: string) => {
  const [faculty = "", name = ""] = path.split("/");
  return { faculty, name };
};

export const withIds = <T extends { _meta: { path: string } }>(files: T[]) =>
  files.map((file) => ({ ...file, id: file._meta.path }));

export const paperExams = <
  T extends {
    faculty: string;
    title: string;
    order: number;
    _meta: { path: string };
  },
>(
  exams: T[],
  faculties: { short: string; _meta: { path: string } }[],
) =>
  withIds(exams).map((exam) => ({
    ...exam,
    facultyShort:
      faculties.find((f) => f._meta.path === exam.faculty)?.short ?? "",
  }));

export const examList = z.array(z.string()).min(1).optional();

export const namesOf = (
  files: { _meta: { path: string } }[],
  faculty: string,
) =>
  files
    .map((file) => pairOf(file._meta.path))
    .filter((file) => file.faculty === faculty)
    .map((file) => file.name);

const figuresDirectory = "public/figures";

const pointsToPixels = 4 / 3;

export async function publish(svg: string, origin: string) {
  const size = /width='([\d.]+)pt' height='([\d.]+)pt'/.exec(svg);
  if (!size) throw new Error(`${origin}: the figure has no size in pt`);
  const name = `${createHash("sha256").update(svg).digest("hex").slice(0, 16)}.svg`;
  await mkdir(figuresDirectory, { recursive: true });
  await writeFile(path.join(figuresDirectory, name), svg);
  return {
    src: `/figures/${name}`,
    width: Math.round(Number(size[1]) * pointsToPixels),
    height: Math.round(Number(size[2]) * pointsToPixels),
  };
}

export function checkFaculty(
  id: string,
  all: { _meta: { path: string } }[],
  origin: string,
) {
  if (!all.some((f) => f._meta.path === id)) {
    throw new Error(`${origin}: unknown faculty "${id}"`);
  }
}
