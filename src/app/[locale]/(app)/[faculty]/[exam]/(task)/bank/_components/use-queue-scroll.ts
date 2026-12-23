import { useEffect, useLayoutEffect, useRef } from "react";
import type { Queue } from "@/features/bank/queue/queue";

const glideMs = 320;
const anchor = 0.3;

const easeInOut = (k: number) =>
  k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;

const rowOf = (list: HTMLElement, id: string) =>
  list.querySelector<HTMLElement>(`[data-id="${id}"]`);

const topOf = (list: HTMLElement, row: HTMLElement) =>
  row.getBoundingClientRect().top - list.getBoundingClientRect().top;

function placeOf(list: HTMLElement, row: HTMLElement) {
  const top = topOf(list, row);
  const seen = top >= 0 && top + row.offsetHeight <= list.clientHeight;
  return seen ? top : undefined;
}

function put(list: HTMLElement, row: HTMLElement, top: number) {
  list.scrollTop += topOf(list, row) - top;
  return placeOf(list, row);
}

interface Motion {
  frame: number;
  until: number;
  complete: boolean;
  home?: number;
  stood?: number;
}

function stop(motion: Motion) {
  cancelAnimationFrame(motion.frame);
  motion.frame = 0;
}

function rest(motion: Motion) {
  stop(motion);
  if (motion.complete) motion.home = motion.stood;
}

function glide(
  list: HTMLElement,
  row: HTMLElement,
  motion: Motion,
  home: number,
  from = topOf(list, row),
) {
  stop(motion);
  motion.home = home;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    motion.stood = put(list, row, home);
    rest(motion);
    return;
  }
  let start: number | undefined;
  const tick = (now: number) => {
    if (!row.isConnected) return stop(motion);
    start ??= now;
    const k = Math.min(1, (now - start) / glideMs);
    motion.stood = put(list, row, home + (from - home) * (1 - easeInOut(k)));
    if (k < 1 || now < motion.until) motion.frame = requestAnimationFrame(tick);
    else rest(motion);
  };
  motion.frame = requestAnimationFrame(tick);
}

export function useQueueScroll(current: string, queue: Queue) {
  const list = useRef<HTMLDivElement>(null);
  const motion = useRef<Motion>({ frame: 0, until: 0, complete: false });
  const shown = useRef<{ current: string; queue: Queue }>(undefined);

  useEffect(() => () => stop(motion.current), []);

  useLayoutEffect(() => {
    const el = list.current;
    const row = el && rowOf(el, current);
    const before = shown.current;
    shown.current = { current, queue };
    if (!el || !row) return;
    const state = motion.current;
    state.complete = queue.visit.some((task) => task.id === current);
    const usual = anchor * el.clientHeight;
    if (!before) {
      state.stood = put(el, row, usual);
    } else if (before.current !== current) {
      const left = rowOf(el, before.current);
      glide(el, row, state, state.home ?? (left && placeOf(el, left)) ?? usual);
    } else if (before.queue !== queue) {
      state.until = performance.now() + glideMs;
      if (!state.frame && state.home !== undefined)
        glide(el, row, state, state.home, state.stood);
    }
  }, [current, queue]);

  const release = () => {
    stop(motion.current);
    motion.current.home = undefined;
  };

  return {
    list,
    release,
    events: {
      onWheel: release,
      onTouchMove: release,
      onKeyDown: release,
      onScroll: () => {
        const el = list.current;
        const row = el && rowOf(el, current);
        const state = motion.current;
        if (!row || state.frame) return;
        const place = placeOf(el, row);
        if (place !== state.stood) state.home = undefined;
        state.stood = place;
      },
    },
    back: () => {
      const el = list.current;
      const row = el && rowOf(el, current);
      if (!el || !row) return;
      glide(el, row, motion.current, anchor * el.clientHeight);
      row.focus({ preventScroll: true });
    },
  };
}
