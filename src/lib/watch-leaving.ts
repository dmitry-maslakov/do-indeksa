import { flush } from "./analytics-browser";

export type Exit = "hidden" | "pagehide" | "navigate";

export function watchLeaving(leave: (exit: Exit) => void, back?: () => void) {
  let away = false;
  const report = (exit: Exit) => {
    if (away) return;
    away = true;
    leave(exit);
  };
  const listening = new AbortController();
  const options = { signal: listening.signal };
  const onVisibility = () => {
    if (document.visibilityState === "hidden") return report("hidden");
    away = false;
    back?.();
  };
  const onPageHide = () => {
    report("pagehide");
    flush();
  };
  document.addEventListener("visibilitychange", onVisibility, options);
  addEventListener("pagehide", onPageHide, options);
  return () => {
    listening.abort();
    report("navigate");
  };
}
