export const scrollToView = (element?: HTMLElement | null) =>
  element?.scrollIntoView({ block: "nearest", behavior: "instant" });

export function focusInView(element?: HTMLElement | null) {
  element?.focus({ preventScroll: true });
  scrollToView(element);
}
