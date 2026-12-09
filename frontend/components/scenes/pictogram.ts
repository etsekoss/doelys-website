import { clamp, ease, mix } from "@/lib/motion";
import type { SceneSetup } from "./scene";

type Shape = (c: OffscreenCanvasRenderingContext2D) => void;

const WIDTH = 300;
const HEIGHT = 200;

function line(c: OffscreenCanvasRenderingContext2D, points: number[][]) {
  c.beginPath();
  points.forEach(([x, y]) => c.lineTo(x, y));
  c.stroke();
}

const shapes = {
  architecture(c) {
    c.beginPath();
    c.moveTo(150, 22);
    c.lineTo(252, 60);
    c.lineTo(150, 98);
    c.lineTo(48, 60);
    c.fill();
    c.lineWidth = 13;
    line(c, [[48, 100], [150, 138], [252, 100]]);
    line(c, [[48, 140], [150, 178], [252, 140]]);
  },
  engineering(c) {
    for (const x of [30, 121, 212]) {
      c.beginPath();
      c.roundRect(x, 62, 58, 76, 14);
      c.fill();
    }
    c.lineWidth = 13;
    line(c, [[88, 100], [121, 100]]);
    line(c, [[179, 100], [212, 100]]);
  },
  modernization(c) {
    c.lineWidth = 21;
    c.beginPath();
    c.arc(150, 104, 66, -0.35 * Math.PI, 1.25 * Math.PI);
    c.stroke();
    c.beginPath();
    c.moveTo(128, 32);
    c.lineTo(118, 80);
    c.lineTo(80, 42);
    c.fill();
  },
  analytics(c) {
    for (const [x, height] of [[44, 62], [102, 112], [160, 84], [218, 150]])
      c.fillRect(x, 176 - height, 40, height);
    c.fillRect(30, 183, 242, 9);
  },
  intelligence(c) {
    const nodes = [[50, 56], [50, 146], [150, 34], [150, 100], [150, 166], [250, 56], [250, 146]];
    c.lineWidth = 6;
    for (const [from, to] of [[0, 2], [0, 3], [1, 3], [1, 4], [2, 5], [3, 5], [3, 6], [4, 6]])
      line(c, [nodes[from], nodes[to]]);
    for (const [x, y] of nodes) {
      c.beginPath();
      c.arc(x, y, 18, 0, 7);
      c.fill();
    }
  },
  operations(c) {
    c.lineWidth = 16;
    line(c, [[20, 104], [90, 104], [122, 34], [168, 172], [200, 104], [280, 104]]);
  },
  governance(c) {
    c.lineWidth = 12;
    line(c, [[150, 18], [230, 48], [224, 112], [200, 152], [150, 184], [100, 152], [76, 112], [70, 48], [150, 18]]);
    line(c, [[110, 96], [140, 124], [190, 72]]);
  },
} satisfies Record<string, Shape>;

/** Turns a shape into a grid of points, as ratios of the width. */
function sample(shape: Shape) {
  const c = new OffscreenCanvas(WIDTH, HEIGHT).getContext("2d", {
    willReadFrequently: true,
  })!;
  c.lineJoin = c.lineCap = "round";
  shape(c);
  const pixels = c.getImageData(0, 0, WIDTH, HEIGHT).data;
  const points: number[][] = [];
  for (let y = 3; y < HEIGHT; y += 6)
    for (let x = 3; x < WIDTH; x += 6)
      if (pixels[(y * WIDTH + x) * 4 + 3] > 110)
        points.push([x / WIDTH, y / WIDTH]);
  return points;
}

/** Points that gather into a shape on arrival, then each time the tile is hovered. */
export const pictogram =
  (name: keyof typeof shapes): SceneSetup =>
  (canvas, signal) => {
    const tile = canvas.parentElement!;
    const colors = tile.classList.contains("tile-dark")
      ? ["#76c7ff", "#fff"]
      : ["#0b2137", "#2e90de"];
    const points = sample(shapes[name]).map(([x, y]) => ({
      x,
      y,
      fromX: x,
      fromY: y,
      delay: 0,
    }));
    let scatter = false;
    let start = -Infinity;

    const arrival = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        scatter = true;
        arrival.disconnect();
      },
      { threshold: 0.35 },
    );
    arrival.observe(canvas);
    signal.addEventListener("abort", () => arrival.disconnect());
    tile.addEventListener(
      "pointerenter",
      (event) => (scatter = event.pointerType === "mouse"),
      { signal },
    );

    return (c, width, _height, time, still) => {
      if (scatter && !still) {
        for (const point of points) {
          point.fromX = Math.random();
          point.fromY = Math.random() * 0.667;
          point.delay = Math.random() * 420;
        }
        start = time;
      }
      scatter = false;

      const radius = width * 0.0072;
      colors.forEach((color, accent) => {
        c.fillStyle = color;
        c.beginPath();
        points.forEach((point, i) => {
          // One point in six takes the accent color.
          if ((i % 6 === 0) !== (accent === 1)) return;
          const ratio = still
            ? 1
            : ease(clamp((time - start - point.delay) / 900));
          const drift = still ? 0 : 0.6;
          const x =
            mix(point.fromX, point.x, ratio) * width +
            Math.sin(time * 0.0011 + i) * drift;
          const y =
            mix(point.fromY, point.y, ratio) * width +
            Math.cos(time * 0.0013 + i * 1.7) * drift;
          c.moveTo(x + radius, y);
          c.arc(x, y, radius, 0, 7);
        });
        c.fill();
      });
    };
  };
