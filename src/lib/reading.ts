import { clamp } from "es-toolkit";
import type { Exit } from "./analytics-schema";
import { secondMs } from "./dates";
import type { Reading } from "./reading-schema";
import { watchLeaving } from "./watch-leaving";

const idleMs = 30 * secondMs;
const activity = ["pointerdown", "pointermove", "keydown", "scroll"];

const visibleNow = () =>
  document.visibilityState === "visible" ? performance.now() : undefined;

export function watchReading(
  node: HTMLElement,
  selector: string,
  report: (reading: Reading, path: string) => void,
) {
  const sections = [...node.querySelectorAll(selector)];
  const path = location.pathname;
  const readId = crypto.randomUUID();
  const sectionMs = sections.map(() => 0);
  const above = (line: number) =>
    sections.filter((section) => section.getBoundingClientRect().top < line)
      .length;
  let seq = 0;
  let depth = 0;
  let reached = 0;
  let current = -1;
  let visibleMs = 0;
  let activeMs = 0;
  let since = visibleNow();
  let activeAt = since;

  const measure = () => {
    const { top, height } = node.getBoundingClientRect();
    depth = Math.max(depth, clamp((innerHeight - top) / height, 0, 1));
    reached = Math.max(reached, above(innerHeight));
    current = above(innerHeight / 2) - 1;
  };
  const act = () => {
    const now = performance.now();
    if (activeAt !== undefined) {
      const spent = Math.min(now - activeAt, idleMs);
      activeMs += spent;
      if (current >= 0) sectionMs[current] = (sectionMs[current] ?? 0) + spent;
    }
    activeAt = since === undefined ? undefined : now;
  };
  const leave = (exit: Exit) => {
    if (exit !== "navigate") measure();
    act();
    if (since !== undefined) visibleMs += performance.now() - since;
    since = undefined;
    activeAt = undefined;
    report(
      {
        read_id: readId,
        sections: sections.length,
        sections_reached: reached,
        last_section: sections[reached - 1]?.id,
        section_ms: sectionMs.map((ms) => Math.round(ms)),
        max_scroll_pct: Math.round(depth * 100),
        visible_ms: Math.round(visibleMs),
        active_ms: Math.round(activeMs),
        exit,
        seq: ++seq,
      },
      path,
    );
  };
  const back = () => {
    since = visibleNow();
    activeAt = since;
  };

  measure();
  const listening = new AbortController();
  const options = { passive: true, signal: listening.signal };
  for (const type of activity) addEventListener(type, act, options);
  addEventListener("scroll", measure, options);
  const stop = watchLeaving(leave, back);
  return () => {
    listening.abort();
    stop();
  };
}
