import type { CSSProperties } from "react";

export const iconNames = ["arrow-up-right", "triangle", "box"] as const;
export const tones = ["blue", "pink", "orange", "cyan", "yellow"] as const;

export type IconName = (typeof iconNames)[number];
export type Tone = (typeof tones)[number];
export type TopicIconData = { text: string } | { name: IconName };

export interface TopicLook {
  icon: TopicIconData;
  tone: Tone;
}

export const toneStyle = (tone: Tone) =>
  ({
    "--tone": `var(--tone-${tone})`,
    "--tint": `var(--tone-${tone}-tint)`,
  }) as CSSProperties;
