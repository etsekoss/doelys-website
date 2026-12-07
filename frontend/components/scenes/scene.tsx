"use client";

import { useEffect, useRef } from "react";
import { animate, requestDraw } from "@/lib/motion";
import { project, team } from "./approach";
import { globe } from "./globe";
import { pictogram } from "./pictogram";

export type SceneDraw = (
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  still: boolean,
) => void;

/** Prepares a drawing. Event listeners must use `signal` to be removed with the canvas. */
export type SceneSetup = (
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
) => SceneDraw;

const scenes = {
  globe,
  project,
  team,
  architecture: pictogram("architecture"),
  engineering: pictogram("engineering"),
  modernization: pictogram("modernization"),
  analytics: pictogram("analytics"),
  intelligence: pictogram("intelligence"),
  operations: pictogram("operations"),
  governance: pictogram("governance"),
} satisfies Record<string, SceneSetup>;

/** A decorative illustration. It never carries information that the text does not. */
export function Scene({
  name,
  className,
}: {
  name: keyof typeof scenes;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const listeners = new AbortController();
    const draw = scenes[name](canvas, listeners.signal);
    let ratio = 1;
    const size = new ResizeObserver(() => {
      ratio = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      requestDraw();
    });
    size.observe(canvas);
    const stop = animate(canvas, (time, still) => {
      const { clientWidth, clientHeight } = canvas;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, clientWidth, clientHeight);
      draw(context, clientWidth, clientHeight, time, still);
    });

    return () => {
      stop();
      size.disconnect();
      listeners.abort();
    };
  }, [name]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
