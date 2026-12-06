// One clock and one frame loop for every animation, so that they can all stop together.

/** `time` only advances while animations run. `still` asks for a static picture. */
export type Draw = (time: number, still: boolean) => void;

const visible = new Set<Draw>();
let paused = false;
let time = 0;
let previous = 0;
let frame = 0;
// Devices that cannot keep up get a static picture, as the art direction asks.
let tooSlow = false;
let slowFrames = 0;

const matches = (query: string) => window.matchMedia(query).matches;

export const prefersReducedMotion = () =>
  matches("(prefers-reduced-motion: reduce)");

function tick(now: number) {
  frame = 0;
  const still =
    paused || tooSlow || prefersReducedMotion() || matches("(max-width: 820px)");
  if (!still) {
    // Under 15 frames per second for a whole second.
    slowFrames = now - previous > 66 ? slowFrames + 1 : 0;
    tooSlow = slowFrames > 15;
    time += Math.min(now - previous, 60);
  }
  previous = now;
  visible.forEach((draw) => draw(time, still));
  if (!still && visible.size) requestDraw();
}

export function requestDraw() {
  if (frame) return;
  frame = requestAnimationFrame(tick);
  // A pause between two drawings must not count as a slow frame.
  previous ||= performance.now();
}

export function setPaused(value: boolean) {
  paused = value;
  document.documentElement.dataset.motion = value ? "paused" : "running";
  requestDraw();
}

/** Calls `draw` on each frame while the element is on screen. Returns a function that stops it. */
export function animate(element: Element, draw: Draw) {
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) visible.add(draw);
    else visible.delete(draw);
    requestDraw();
  });
  observer.observe(element);
  return () => {
    observer.disconnect();
    visible.delete(draw);
  };
}

export const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

export const mix = (from: number, to: number, ratio: number) =>
  from + (to - from) * ratio;

export const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
