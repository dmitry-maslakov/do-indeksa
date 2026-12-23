import "server-only";
import { getPracticeLog } from "./attempt-log";
import {
  openSitting,
  type SittingState,
  sittingState,
} from "./learning/sitting-state";

export async function getSittingState(
  profileId: string,
  taskId: string,
): Promise<SittingState> {
  const log = await getPracticeLog(profileId, taskId);
  return log ? sittingState(log, Date.now()) : openSitting;
}
