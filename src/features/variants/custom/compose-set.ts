import "server-only";
import { getTask } from "@/features/catalog/tasks";
import {
  inExamOrder,
  positionPools,
  testPool,
} from "@/features/variants/variants";
import { compose, swap } from "./compose";

export const composeTaskIds = (
  examId: string,
  input: Parameters<typeof compose>[1],
  seed: string,
) => {
  const { ids, fallback } = compose(
    { byPosition: positionPools(examId), byTopic: testPool(examId) },
    input,
    seed,
  );
  return { ids: inExamOrder(examId, ids), fallback };
};

export const swapIds = (examId: string, ids: string[]) => {
  const pool = testPool(examId);
  return ids.map((id, i) =>
    swap(pool.get(getTask(id)?.topic ?? "") ?? [], ids, i),
  );
};
