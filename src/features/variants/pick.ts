import { range, sample, shuffle } from "es-toolkit";

export function pick(groups: string[][], size: number) {
  const filled = groups.filter((group) => group.length > 0);
  const drawn = new Set(shuffle(range(filled.length)).slice(0, size));
  return filled.flatMap((group, i) => (drawn.has(i) ? sample(group) : []));
}
