"use client";

import type { ReactNode } from "react";
import { observe } from "react-intersection-observer";

const shownFrom = 0.4;

function playInView(node: Element | null) {
  if (!node) return;
  let met = false;
  return observe(
    node,
    (_, { isIntersecting, intersectionRatio }) => {
      const animations = node.getAnimations({ subtree: true });
      const shown = isIntersecting && intersectionRatio >= shownFrom;
      if (shown) {
        for (const animation of animations)
          if (animation.playState === "paused") animation.play();
      } else if (!met || !isIntersecting) {
        for (const animation of animations) {
          animation.pause();
          animation.currentTime = 0;
        }
      }
      met = true;
    },
    { threshold: [0, shownFrom] },
  );
}

interface SampleStageProps {
  className: string;
  children: ReactNode;
}

export function SampleStage({ className, children }: SampleStageProps) {
  return (
    <div ref={playInView} className={className}>
      {children}
    </div>
  );
}
