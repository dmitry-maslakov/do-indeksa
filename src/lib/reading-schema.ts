import { z } from "zod";
import { text } from "./analytics-schema";

const reading = z.strictObject({
  read_id: z.uuid(),
  sections: z.int().min(0),
  sections_reached: z.int().min(0),
  last_section: text.optional(),
  section_ms: z.array(z.int().min(0)).optional(),
  max_scroll_pct: z.int().min(0).max(100),
  visible_ms: z.int().min(0),
  active_ms: z.int().min(0).optional(),
  exit: z.enum(["hidden", "pagehide", "navigate"]),
  seq: z.int().min(1),
});

export const readingProps = reading.shape;

export type Reading = z.infer<typeof reading>;
