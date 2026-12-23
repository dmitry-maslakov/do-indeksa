import { uniq } from "es-toolkit";

export function customTaskIds(
  id: string,
  size: number,
  taskExists: (taskId: string) => unknown,
) {
  const set = /^set-([a-z0-9-]+(?:\.[a-z0-9-]+)*)$/.exec(id)?.[1];
  if (!set) return;
  const taskIds = uniq(set.split("."));
  if (taskIds.length <= size && taskIds.every((taskId) => taskExists(taskId)))
    return taskIds;
}

export const setId = (taskIds: string[]) => `set-${taskIds.join(".")}`;
