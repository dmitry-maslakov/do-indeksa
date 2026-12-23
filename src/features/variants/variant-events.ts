import { z } from "zod";
import { defineEvent, type EventMap, text } from "@/lib/analytics-schema";
import { readingProps } from "@/lib/reading-schema";
import { composeModes } from "./custom/compose";
import { isVariant } from "./variants";

const variantComposeStarted = defineEvent("variant_compose_started", {
  mode: z.enum(composeModes),
  preset: z.enum(["all", "weak", "custom"]),
  topics: z.array(text).max(30).optional(),
  size: z.int().positive(),
});

const solutionsRead = defineEvent("solutions_read", {
  ...readingProps,
  variant_id: z.string().refine(isVariant),
});

export const clientEvents = [variantComposeStarted, solutionsRead] as const;

declare module "@/lib/analytics-browser" {
  interface BrowserEvents extends EventMap<typeof clientEvents> {}
}
