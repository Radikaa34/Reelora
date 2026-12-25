"use client";

import { useEffect, useRef } from "react";
import { createPetalSprites, drawPetal, fitCanvas } from "./petals";
import "./sakura.css";

const random = (min: number, max: number) => min + Math.random() * (max - min);

// Petals drifting down over the page, as if from a tree just out of view.
export default function SakuraFall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let { context, width, height } = fitCanvas(canvas);
    if (!context) return;

    const sprites = createPetalSprites();
    const spawn = (anywhere: boolean) => {
      const depth = Math.random(); // 0 = far, 1 = near
      return {
        sprite: sprites[Math.floor(Math.random() * sprites.length)],
        x: random(-0.1, 1.1) * width,
        y: anywhere ? random(0, height) : random(-80, -20),
        size: 9 + depth * 15,
        fall: 24 + depth * 46, // pixels per second
        sway: random(14, 46),
        angle: random(0, Math.PI * 2),
        spin: random(-1.1, 1.1),
        phase: random(0, Math.PI * 2),
        alpha: 0.45 + depth * 0.45,
      };
    };
    const petals = Array.from({ length: width < 700 ? 22 : 48 }, () => spawn(true));

    let frame = 0;
    let previous = performance.now();
    const draw = (now: number) => {
      const step = Math.min(now - previous, 50) / 1000;
      previous = now;
      const time = now / 1000;
      context!.clearRect(0, 0, width, height);
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        const gust = 14 + Math.sin(time * 0.23) * 18; // a slow, changing breeze
        p.y += p.fall * step;
        p.x += (gust + Math.sin(time * 0.9 + p.phase) * p.sway) * step;
        p.angle += p.spin * step;
        if (p.y > height + 30 || p.x > width + 60 || p.x < -0.15 * width) petals[i] = spawn(false);
        drawPetal(context!, p.sprite, p.x, p.y, p.size, p.angle, time * p.spin * 2 + p.phase, p.alpha);
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    const resize = () => ({ context, width, height } = fitCanvas(canvas));
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="sakura-fall" aria-hidden="true" />;
}
