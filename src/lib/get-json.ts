import { withTimeout } from "es-toolkit";
import { requestLimitMs } from "./request-limit";

export const getJson = <T>(url: string, signal: AbortSignal): Promise<T> =>
  withTimeout(async () => {
    const response = await fetch(url, { signal });
    if (!response.ok)
      throw new Error(`${url} failed: ${response.status}`, {
        cause: response.status,
      });
    return response.json();
  }, requestLimitMs);
