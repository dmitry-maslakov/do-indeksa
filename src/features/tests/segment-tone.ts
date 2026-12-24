import type { Segment } from "./review";

export const segmentTone: Record<Segment, string> = {
  done: "bg-success-tint text-success-text",
  partial: "bg-overtime-tint text-overtime-text",
  error: "bg-error-tint text-error-text",
  dontKnow: "bg-untouched text-muted-foreground",
  none: "bg-untouched text-subtle",
};

export const chipOf = (segment: Segment, penalized: boolean) =>
  penalized && segment === "none"
    ? "border border-input border-dashed text-subtle"
    : segmentTone[segment];
