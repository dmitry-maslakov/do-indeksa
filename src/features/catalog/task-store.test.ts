import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let directory: string;

const store = (content: string) =>
  writeFile(path.join(directory, ".content-collections/tasks.json"), content);

async function load() {
  vi.resetModules();
  return (await import("./task-store")).allTasks;
}

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "tasks-"));
  await mkdir(path.join(directory, ".content-collections"));
  vi.spyOn(process, "cwd").mockReturnValue(directory);
  vi.stubEnv("NODE_ENV", "production");
  vi.stubGlobal("bankTasks", undefined);
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true });
});

it("reads the file once for all copies of the module", async () => {
  await store('[{"id":"log-001"}]');
  const first = await load();
  await store('[{"id":"log-002"}]');
  expect(first).toEqual([{ id: "log-001" }]);
  expect(await load()).toBe(first);
});

it.each([
  ["missing", null],
  ["broken", '[{"id":"log-001"'],
  ["empty", "[]"],
])("stops the server when the file is %s", async (_, content) => {
  if (content !== null) await store(content);
  const exit = vi.spyOn(process, "exit").mockImplementation(() => {
    throw new Error("stopped");
  });
  const log = vi.spyOn(console, "error").mockReturnValue();
  await expect(load()).rejects.toThrow("stopped");
  expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  expect(log.mock.calls).toEqual([
    [
      `${path.join(directory, ".content-collections/tasks.json")} is missing, broken or empty`,
    ],
  ]);
});
