"use client";

import { useEffect, useRef } from "react";
import { animate } from "@/lib/motion";

/** Decorative signature that slides by itself, and faster while the page scrolls. */
export function Marquee({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = ref.current!;
    let x = 0;
    let previousTime = 0;
    let previousScroll = scrollY;
    let speed = 0;
    let width = 0;
    const size = new ResizeObserver(() => {
      // The text is repeated, so half of the track is a full cycle.
      width = track.scrollWidth / 2;
    });
    size.observe(track);
    const stop = animate(track.parentElement!, (time, still) => {
      if (still) return;
      speed += (scrollY - previousScroll - speed) * 0.2;
      previousScroll = scrollY;
      x += (time - previousTime) * 0.05 + Math.abs(speed) * 0.6;
      previousTime = time;
      x %= width || 1;
      track.style.transform = `translate3d(${-x.toFixed(1)}px, 0, 0)`;
    });
    return () => {
      stop();
      size.disconnect();
    };
  }, []);

  return (
    <div className="marquee" aria-hidden="true">
      <div ref={ref}>
        {[1, 2, 3, 4].map((copy) => (
          <span key={copy}>{text}</span>
        ))}
      </div>
    </div>
  );
}
