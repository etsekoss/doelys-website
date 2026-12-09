"use client";

import { useState } from "react";
import { setPaused } from "@/lib/motion";
import type { Content } from "@/content";
import { Icon } from "./icon";

/** Stops every continuous animation of the page (F-24). */
export function MotionToggle({ labels }: { labels: Content["motion"] }) {
  const [paused, setState] = useState(false);
  const label = paused ? labels.play : labels.pause;

  return (
    <button
      type="button"
      className="hero-bar-control motion-toggle"
      aria-label={label}
      title={label}
      onClick={() => {
        setPaused(!paused);
        setState(!paused);
      }}
    >
      <span className="icon-ring">
        <Icon name={paused ? "play" : "pause"} />
      </span>
    </button>
  );
}
