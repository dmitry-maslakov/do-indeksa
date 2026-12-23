import { isRepeat } from "../../repeats/history";
import type { Rule } from "../contracts";

const repeatsAllowed = 2;

const repeatsWindow = 6;

export const maxRepeats: Rule = {
  allows: ({ taskId }, { learning, picked, now }) =>
    !isRepeat(taskId, learning, now) ||
    picked
      .slice(Math.max(0, picked.length + 1 - repeatsWindow))
      .filter((p) => isRepeat(p.taskId, learning, now)).length < repeatsAllowed,
};
