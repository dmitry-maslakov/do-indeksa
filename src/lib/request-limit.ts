import { secondMs } from "./dates";

export const requestLimitMs = 15 * secondMs;

export function limitActions() {
  const send = window.fetch;
  window.fetch = async (input, init) => {
    if (init?.signal || !new Headers(init?.headers).has("next-action"))
      return send(input, init);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), requestLimitMs);
    try {
      return await send(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };
}
