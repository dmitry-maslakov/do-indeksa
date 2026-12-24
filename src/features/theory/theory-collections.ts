import { readFile } from "node:fs/promises";
import path from "node:path";
import { defineCollection } from "@content-collections/core";
import { uniqBy } from "es-toolkit";
import { z } from "zod";
import { exams, topics } from "@/features/catalog/catalog-collections";
import {
  examList,
  publish,
  renders,
  root,
  withIds,
} from "@/features/catalog/content-build";
import {
  examsProblem,
  methodProblem,
  sectionsProblem,
} from "@/features/catalog/content-rules";
import { markdownCheck } from "@/lib/markdown-check";
import { headline } from "@/lib/plain-text";
import { images, sections, theoryPlugins } from "./blocks";

const checkTheory = markdownCheck(theoryPlugins);

const theoryRoot = `${root}/theory`;

async function theoryImage(url: string, directory: string, origin: string) {
  if (!url.endsWith(".svg"))
    throw new Error(`${origin}: "${url}" is not an svg`);
  const svg = await readFile(path.join(theoryRoot, directory, url), "utf8");
  return [url, await publish(svg, `${origin}: "${url}"`)] as const;
}

export const theories = defineCollection({
  name: "theories",
  directory: theoryRoot,
  include: "*/index.md",
  schema: z.strictObject({
    content: z.string().min(1),
    exams: examList,
    sections: z.record(z.string(), z.array(z.string()).min(1)).default({}),
  }),
  transform: async ({ sections: limits, ...theory }, { documents, cache }) => {
    const { content, exams: listed, _meta } = theory;
    const origin = _meta.filePath;
    const topic = _meta.directory;
    if (!documents(topics).some((t) => t._meta.path === topic)) {
      throw new Error(`${origin}: unknown topic "${topic}"`);
    }
    const parts = sections(content);
    const scope = { topic, exams: listed };
    const known = withIds(documents(exams));
    const unfit =
      examsProblem(scope, known) ??
      sectionsProblem(
        limits,
        { ...scope, titles: parts.map((p) => p.title) },
        known,
      );
    if (unfit) throw new Error(`${origin}: ${unfit}`);
    await renders(cache, [content], origin, checkTheory);
    if (uniqBy(parts, (p) => p.id).length !== parts.length) {
      throw new Error(`${origin}: section titles must differ`);
    }
    const files = await Promise.all(
      images(content).map((url) => theoryImage(url, topic, origin)),
    );
    return {
      ...theory,
      topic,
      sections: parts.map((p) => ({ ...p, exams: limits[p.title] })),
      images: Object.fromEntries(files),
    };
  },
});

export const methods = defineCollection({
  name: "methods",
  directory: theoryRoot,
  include: "*/methods/*.md",
  schema: z.strictObject({
    name: z.string().min(1),
    when: z.string().min(1),
    order: z.number().int(),
    exams: examList,
    content: z.string().min(1),
  }),
  transform: async (method, { documents, cache }) => {
    const origin = method._meta.filePath;
    const [topic = "", , slug = ""] = method._meta.path.split("/");
    const theory = documents(theories).find((t) => t._meta.directory === topic);
    if (!theory) throw new Error(`${origin}: no theory for topic "${topic}"`);
    const unfit =
      examsProblem({ ...method, topic }, withIds(documents(exams))) ??
      methodProblem(method, theory);
    if (unfit) throw new Error(`${origin}: ${unfit}`);
    await renders(cache, [method.name, method.when], origin);
    await renders(cache, [method.content], origin, checkTheory);
    return {
      ...method,
      plainName: headline(method.name),
      topic,
      slug,
      exams: method.exams ?? theory.exams,
    };
  },
});
