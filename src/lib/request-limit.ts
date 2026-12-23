import { delay } from "es-toolkit";
import { secondMs } from "./dates";

export const requestLimitMs = 15 * secondMs;
export const resendPauseMs = secondMs;

export function limitActions() {
  const send = window.fetch;
  window.fetch = async (input, init) => {
    if (init?.signal || !new Headers(init?.headers).has("next-action"))
      return send(input, init);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), requestLimitMs);
    try {
      return await send(input, { ...init, signal: controller.signal });
    } catch (error) {
      if (!controller.signal.aborted) await delay(resendPauseMs);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };
}
