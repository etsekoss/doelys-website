import { clamp, ease, mix, prefersReducedMotion, requestDraw } from "@/lib/motion";
import { LAND } from "./land";
import type { SceneSetup } from "./scene";

const FULL_CIRCLE = Math.PI * 2;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

// The map covers 77 rows of latitude, from 56° south, with a point every 1.8°.
const STEP = 1.8;
const FIRST_LATITUDE = -56;
const MAP_ROWS = 77;

const ORBITS = [
  { width: 1.26, height: 0.36, tilt: -0.32, speed: 1 / 15000, start: 0.6 },
  { width: 1.1, height: 0.54, tilt: 0.44, speed: -1 / 21000, start: 2.4 },
];

/** Points of the sphere as flat lists of x, y, z. */
function createPoints() {
  const bits = atob(LAND);
  const land: number[] = [];
  const ocean: number[] = [];
  let index = 0;
  for (let row = -17; row <= 80; row++) {
    const latitude = radians(FIRST_LATITUDE + row * STEP);
    const count = Math.max(1, Math.round((360 * Math.cos(latitude)) / STEP));
    const mapped = row >= 0 && row < MAP_ROWS;
    for (let i = 0; i < count; i++) {
      const isLand =
        mapped && ((bits.charCodeAt(index >> 3) >> (index & 7)) & 1) === 1;
      if (mapped) index++;
      if (!isLand && (i + row) % 2) continue;
      const longitude = radians(-180 + ((i + 0.5) * 360) / count);
      (isLand ? land : ocean).push(
        Math.cos(latitude) * Math.sin(longitude),
        Math.sin(latitude),
        Math.cos(latitude) * Math.cos(longitude),
      );
    }
  }
  return { land, ocean };
}

/** Turns slowly, then slides and grows while the visitor leaves the hero. */
export const globe: SceneSetup = (canvas, signal) => {
  const { land, ocean } = createPoints();
  const opening = canvas.parentElement!;
  const pointer = { x: 0, y: 0 };
  const shift = { x: 0, y: 0 };

  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse") return;
      pointer.x = event.clientX / innerWidth - 0.5;
      pointer.y = event.clientY / innerHeight - 0.5;
    },
    { passive: true, signal },
  );
  // How far the visitor has scrolled through the scene, read only when it changes.
  let scrolled = 0;
  const measure = () => {
    const { top, height } = opening.getBoundingClientRect();
    scrolled = clamp((-top / Math.max(1, height - innerHeight)) * 1.08);
    requestDraw();
  };
  measure();
  window.addEventListener("scroll", measure, { passive: true, signal });
  window.addEventListener("resize", measure, { passive: true, signal });

  return (c, width, height, time, still) => {
    const progress = prefersReducedMotion() ? 0 : ease(scrolled);
    const intro = still ? 1 : ease(clamp((time - 200) / 1800));
    if (!still) {
      shift.x += (pointer.x - shift.x) * 0.05;
      shift.y += (pointer.y - shift.y) * 0.05;
    }

    // Position, radius and opacity at the top of the page, then at the end of the scene.
    let start: number[];
    let end: number[];
    if (width < 821) {
      const radius = Math.min(width * 0.36, height * 0.2);
      start = [width * 0.5, height - 62 - radius * 1.34, radius, 0.94];
      end = [width * 0.5, height * 1.06, width * 1.02, 0.34];
    } else {
      const content = Math.min(1320, width - 2 * clamp(width * 0.05, 20, 72));
      const left = (width - content) / 2 + content * 0.52;
      const radius = Math.min((width - 26 - left) / 2.2, height * 0.4);
      const spare = Math.max(0, (width - 26 - left - 2.2 * radius) / 2);
      start = [
        left + 16 + radius + spare - shift.x * 22,
        height * 0.5 - shift.y * 16,
        radius,
        1,
      ];
      end = [width * 0.16, height * 0.58, height * 0.86, 0.34];
    }
    const x = mix(start[0], end[0], progress);
    const y = mix(start[1], end[1], progress);
    const radius = mix(start[2], end[2], progress) * mix(0.9, 1, intro);
    const orbitOpacity = 1 - progress;
    const dotScale = mix(1, 0.62, progress);
    const rotation = -0.75 + time * 0.0000785 + progress * 0.8;

    const radialGradient = (
      from: [number, number, number],
      to: [number, number, number],
      inner: string,
      outer: string,
    ) => {
      const gradient = c.createRadialGradient(...from, ...to);
      gradient.addColorStop(0, inner);
      gradient.addColorStop(1, outer);
      return gradient;
    };

    const drawOrbits = (front: boolean) => {
      if (orbitOpacity < 0.02) return;
      for (const orbit of ORBITS) {
        const a = radius * orbit.width;
        const b = radius * orbit.height;
        c.lineWidth = 1;
        c.strokeStyle = `rgba(118,199,255,${(front ? 0.46 : 0.16) * orbitOpacity})`;
        c.beginPath();
        c.ellipse(x, y, a, b, orbit.tilt, front ? 0 : Math.PI, front ? Math.PI : FULL_CIRCLE);
        c.stroke();

        const angle = orbit.start + time * orbit.speed * FULL_CIRCLE;
        if (Math.sin(angle) > 0 !== front) continue;
        const u = a * Math.cos(angle);
        const v = b * Math.sin(angle);
        const px = x + u * Math.cos(orbit.tilt) - v * Math.sin(orbit.tilt);
        const py = y + u * Math.sin(orbit.tilt) + v * Math.cos(orbit.tilt);
        c.fillStyle = `rgba(214,238,255,${(front ? 1 : 0.4) * orbitOpacity})`;
        c.beginPath();
        c.arc(px, py, front ? 3 : 2, 0, FULL_CIRCLE);
        c.fill();
        if (!front) continue;
        c.fillStyle = radialGradient(
          [px, py, 0],
          [px, py, 14],
          `rgba(118,199,255,${0.55 * orbitOpacity})`,
          "rgba(118,199,255,0)",
        );
        c.beginPath();
        c.arc(px, py, 14, 0, FULL_CIRCLE);
        c.fill();
      }
    };

    const cosRotation = Math.cos(rotation);
    const sinRotation = Math.sin(rotation);
    const cosTilt = Math.cos(0.3);
    const sinTilt = Math.sin(0.3);

    /** Draws the visible points in four groups, from the edge to the center. */
    const drawPoints = (
      points: number[],
      scale: number,
      opacity: number,
      opacityStep: number,
    ) => {
      const groups: number[][] = [[], [], [], []];
      for (let i = 0; i < points.length; i += 3) {
        const turnedX = points[i] * cosRotation - points[i + 2] * sinRotation;
        const turnedZ = points[i] * sinRotation + points[i + 2] * cosRotation;
        const depth = points[i + 1] * sinTilt + turnedZ * cosTilt;
        if (depth < 0.03) continue;
        const px = x + radius * turnedX;
        const py = y - radius * (points[i + 1] * cosTilt - turnedZ * sinTilt);
        if (px < -6 || px > width + 6 || py < -6 || py > height + 6) continue;
        groups[Math.min(3, Math.floor(depth * 4))].push(px, py);
      }
      groups.forEach((group, index) => {
        const size = Math.min(7, radius * (0.0032 + 0.0011 * index) * scale);
        c.fillStyle = `rgba(134,207,255,${opacity + opacityStep * index})`;
        c.beginPath();
        for (let i = 0; i < group.length; i += 2) {
          c.moveTo(group[i] + size, group[i + 1]);
          c.arc(group[i], group[i + 1], size, 0, FULL_CIRCLE);
        }
        c.fill();
      });
    };

    c.globalAlpha = mix(start[3], end[3], progress) * intro;
    c.fillStyle = radialGradient(
      [x, y, radius * 0.86],
      [x, y, radius * 1.26],
      "rgba(46,144,222,.32)",
      "rgba(46,144,222,0)",
    );
    c.fillRect(x - radius * 1.3, y - radius * 1.3, radius * 2.6, radius * 2.6);
    drawOrbits(false);
    c.fillStyle = radialGradient(
      [x - radius * 0.36, y - radius * 0.42, radius * 0.08],
      [x, y, radius],
      "rgba(38,119,178,.5)",
      "rgba(10,40,70,.86)",
    );
    c.beginPath();
    c.arc(x, y, radius, 0, FULL_CIRCLE);
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = "rgba(118,199,255,.5)";
    c.stroke();
    drawPoints(ocean, dotScale * 0.62, 0.05, 0.035);
    drawPoints(land, dotScale, 0.32, 0.22);
    drawOrbits(true);
    c.globalAlpha = 1;
  };
};
