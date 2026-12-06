import { clamp, ease, mix } from "@/lib/motion";
import type { SceneSetup } from "./scene";

type Context = CanvasRenderingContext2D;

const BRIGHT = "#76c7ff";
const FAINT = "rgba(118,199,255,.3)";
const OUTLINE = "rgba(118,199,255,.62)";
const LOOP = 7600;

/** Plays a drawing made on a 480 × 200 area in a loop. Its phase goes from 0 to 1. */
const loop =
  (draw: (c: Context, phase: number) => void): SceneSetup =>
  (canvas) => {
    let start = -1;
    return (c, width, height, time, still) => {
      if (start < 0 && canvas.getBoundingClientRect().top < innerHeight * 0.86)
        start = time;
      const scale = Math.min(width / 480, height / 200);
      c.save();
      c.translate((width - 480 * scale) / 2, (height - 200 * scale) / 2);
      c.scale(scale, scale);
      c.lineCap = c.lineJoin = "round";
      // At 0.8, the story is complete: this is the static picture.
      draw(c, still ? 0.8 : start < 0 ? 0 : ((time - start) % LOOP) / LOOP);
      c.restore();
    };
  };

function circle(c: Context, x: number, y: number, radius: number) {
  c.beginPath();
  c.arc(x, y, radius, 0, 7);
}

function halo(c: Context, x: number, y: number, radius: number, opacity: number) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(118,199,255,${opacity})`);
  gradient.addColorStop(1, "rgba(118,199,255,0)");
  c.fillStyle = gradient;
  circle(c, x, y, radius);
  c.fill();
}

const fadeOut = (phase: number) => (phase > 0.9 ? (1 - phase) / 0.1 : 1);

// Two Bézier curves joined in the middle.
const PATH = [
  [44, 150, 150, 150, 150, 58, 240, 100],
  [240, 100, 330, 142, 330, 142, 436, 50],
];

function pointOnPath(ratio: number) {
  const curve = PATH[ratio < 0.5 ? 0 : 1];
  const t = ratio < 0.5 ? ratio * 2 : ratio * 2 - 1;
  const weights = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3];
  const sum = (axis: number) =>
    weights.reduce((total, weight, i) => total + weight * curve[i * 2 + axis], 0);
  return { x: sum(0), y: sum(1) };
}

function tracePath(c: Context, end: number) {
  c.beginPath();
  const steps = Math.max(2, Math.round(64 * end));
  for (let i = 0; i <= steps; i++) {
    const { x, y } = pointOnPath((end * i) / steps);
    c.lineTo(x, y);
  }
  c.stroke();
}

/** A project led from start to finish. */
export const project = loop((c, phase) => {
  const progress = phase < 0.6 ? ease(phase / 0.6) : 1;
  const opacity = fadeOut(phase);

  c.lineWidth = 1.5;
  c.strokeStyle = FAINT;
  tracePath(c, 1);
  if (progress > 0) {
    c.globalAlpha = opacity;
    c.lineWidth = 2.6;
    c.strokeStyle = BRIGHT;
    tracePath(c, progress);
    c.globalAlpha = 1;
  }

  [0, 0.25, 0.5, 0.75, 1].forEach((step, i) => {
    const { x, y } = pointOnPath(step);
    const last = step === 1;
    const reached = i ? clamp((progress - step) / 0.04 + 1) * opacity : 1;
    const radius = last ? 15 : i ? 5.5 : 7;
    if (last && reached > 0) halo(c, x, y, 38, 0.42 * reached);
    circle(c, x, y, radius);
    c.fillStyle = "#0b2137";
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = OUTLINE;
    c.stroke();
    if (reached <= 0) return;
    c.globalAlpha = reached;
    circle(c, x, y, radius);
    c.fillStyle = BRIGHT;
    c.fill();
    if (last) {
      c.lineWidth = 2.6;
      c.strokeStyle = "#071321";
      c.beginPath();
      c.moveTo(x - 6, y + 0.5);
      c.lineTo(x - 1.6, y + 4.8);
      c.lineTo(x + 6.4, y - 4.4);
      c.stroke();
    }
    c.globalAlpha = 1;
  });

  if (progress > 0 && progress < 1) {
    const { x, y } = pointOnPath(progress);
    halo(c, x, y, 18, 0.6);
    circle(c, x, y, 3.6);
    c.fillStyle = "#eaf6ff";
    c.fill();
  }
});

const TEAM = [80, 160, 240, 320, 400];
const TEAM_Y = 106;
// Places to fill, with the moment each specialist starts to arrive.
const ARRIVALS = [
  { place: 2, start: 0.08 },
  { place: 4, start: 0.2 },
];

/** Specialists who join an existing team. */
export const team = loop((c, phase) => {
  const opacity = fadeOut(phase);
  const arrivals = ARRIVALS.map(({ place, start }) => ({
    place,
    travel: ease(clamp((phase - start) / 0.32)),
    settled: clamp((phase - start - 0.32) / 0.14),
  }));

  c.lineWidth = 1.5;
  c.strokeStyle = FAINT;
  c.beginPath();
  c.moveTo(TEAM[0], TEAM_Y);
  c.lineTo(TEAM[4], TEAM_Y);
  c.stroke();
  for (const { place, travel, settled } of arrivals) {
    if (travel < 1) continue;
    c.globalAlpha = opacity * clamp(settled * 2.5);
    c.lineWidth = 2.6;
    c.strokeStyle = BRIGHT;
    c.beginPath();
    c.moveTo(TEAM[place - 1], TEAM_Y);
    c.lineTo(TEAM[Math.min(4, place + 1)], TEAM_Y);
    c.stroke();
    c.globalAlpha = 1;
  }

  TEAM.forEach((x, i) => {
    const empty = ARRIVALS.some(({ place }) => place === i);
    circle(c, x, TEAM_Y, 24);
    c.fillStyle = "#0b2137";
    c.fill();
    c.lineWidth = 1.5;
    c.setLineDash(empty ? [4, 5] : []);
    c.strokeStyle = OUTLINE;
    c.stroke();
    c.setLineDash([]);
    if (empty) return;
    circle(c, x, TEAM_Y, 14);
    c.fillStyle = "rgba(118,199,255,.32)";
    c.fill();
  });

  for (const { place, travel, settled } of arrivals) {
    const x = TEAM[place] + 70 * (1 - travel) ** 2;
    const y = mix(-34, TEAM_Y, travel);
    c.globalAlpha = opacity;
    if (travel >= 1) {
      c.lineWidth = 1.8;
      c.strokeStyle = BRIGHT;
      circle(c, TEAM[place], TEAM_Y, 24);
      c.stroke();
      if (settled < 1) {
        c.globalAlpha = opacity * (1 - settled) * 0.7;
        circle(c, TEAM[place], TEAM_Y, 24 + settled * 20);
        c.stroke();
        c.globalAlpha = opacity;
      }
    }
    halo(c, x, y, 32, 0.45);
    circle(c, x, y, 14);
    c.fillStyle = BRIGHT;
    c.fill();
    circle(c, x, y, 4.5);
    c.fillStyle = "#eaf6ff";
    c.fill();
  }
  c.globalAlpha = 1;
});
