"use client";

import { useEffect } from "react";
import { prefersReducedMotion } from "@/lib/motion";

/** Reveals content on scroll and lights up the cards under the pointer. */
export function PageEffects() {
  useEffect(() => {
    const listeners = new AbortController();
    document.addEventListener(
      "pointermove",
      (event) => {
        const card = (event.target as Element).closest<HTMLElement>("[data-spot]");
        if (!card) return;
        const { left, top } = card.getBoundingClientRect();
        card.style.setProperty("--x", `${event.clientX - left}px`);
        card.style.setProperty("--y", `${event.clientY - top}px`);
      },
      { passive: true, signal: listeners.signal },
    );

    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          (target as HTMLElement).dataset.reveal = "done";
          observer.unobserve(target);
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
    );
    if (!prefersReducedMotion()) {
      document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((element) => {
        if (element.getBoundingClientRect().top < innerHeight) return;
        element.dataset.reveal = "pending";
        observer.observe(element);
      });
    }

    return () => {
      listeners.abort();
      observer.disconnect();
    };
  }, []);

  return null;
}
