import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Task } from "content-collections";
import { attempt } from "es-toolkit";

const tasksFile = path.join(process.cwd(), ".content-collections/tasks.json");

function readTasks() {
  const [, tasks] = attempt<Task[], Error>(() =>
    JSON.parse(readFileSync(tasksFile, "utf8")),
  );
  if (!tasks?.length) {
    console.error(`${tasksFile} is missing, broken or empty`);
    process.exit(1);
  }
  return tasks;
}

const globalForTasks = globalThis as unknown as { bankTasks?: Task[] };

function sharedTasks() {
  globalForTasks.bankTasks ??= readTasks();
  return globalForTasks.bankTasks;
}

export const allTasks =
  process.env.NODE_ENV === "production"
    ? sharedTasks()
    : (await import("content-collections")).allTasks;
