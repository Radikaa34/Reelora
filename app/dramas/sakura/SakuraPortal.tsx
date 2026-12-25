"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { createPetalSprites, drawPetal, fitCanvas } from "./petals";
import { createVortex, RING_AT } from "./vortex";
import "./sakura.css";

const TURN = Math.PI * 2;
const random = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = gsap.utils.clamp(0, 1);

export default function SakuraPortal({ onDone }: { onDone: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const skipRef = useRef<() => void>(onDone);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onDone();
      return;
    }

    let { context, width, height } = fitCanvas(canvas);
    if (!context) {
      onDone();
      return;
    }

    const sprites = createPetalSprites();
    const vortex = createVortex(sprites);
    const small = Math.min(width, height) < 700;

    // Loose petals circling the ring, and a fine dust of tiny ones
    const petals = Array.from({ length: small ? 70 : 130 }, (_, i) => ({
      sprite: sprites[i % sprites.length],
      angle: random(0, TURN),
      orbit: random(1.04, 1.6),
      speed: random(0.4, 1.3),
      size: random(9, 22),
      spin: random(-3, 3),
      phase: random(0, TURN),
    }));
    const dust = Array.from({ length: small ? 120 : 220 }, (_, i) => ({
      sprite: sprites[i % sprites.length],
      angle: random(0, TURN),
      orbit: 1 + Math.pow(Math.random(), 2) * 0.85,
      speed: random(0.15, 0.8),
      size: random(4, 8),
      phase: random(0, TURN),
    }));

    // Petals that sweep past as you go through the portal
    const storm = Array.from({ length: small ? 140 : 280 }, (_, i) => ({
      sprite: sprites[i % sprites.length],
      angle: random(0, TURN),
      orbit: Math.sqrt(Math.random()),
      size: random(30, 90),
      spin: random(-3, 3),
    }));

    // size: portal radius (1 = resting size). zoom: rush to full screen.
    const state = { size: 0, zoom: 0, storm: 0, backdrop: 1, dust: 0 };
    let time = 0;

    const draw = (_: number, delta: number) => {
      const c = context!;
      time += Math.min(delta, 50) / 1000;
      const cx = width / 2;
      const cy = height / 2;
      const reach = Math.hypot(cx, cy);
      const rest = Math.min(width, height) * 0.33;
      const radius = rest * state.size + (reach * 1.35 - rest * state.size) * state.zoom;

      c.clearRect(0, 0, width, height);

      if (state.backdrop > 0) {
        const sky = c.createRadialGradient(cx, cy, 0, cx, cy, reach);
        sky.addColorStop(0, "#32102a");
        sky.addColorStop(1, "#08040d");
        c.globalAlpha = state.backdrop;
        c.fillStyle = sky;
        c.fillRect(0, 0, width, height);
        c.globalAlpha = 1;
      }

      if (radius > 1) {
        // Dark depth inside the doorway, with a soft edge hidden under the petals
        const depth = c.createRadialGradient(cx, cy, 0, cx, cy, radius);
        depth.addColorStop(0, "#030106");
        depth.addColorStop(0.86, "#0d0512");
        depth.addColorStop(1, "rgba(13, 5, 18, 0)");
        c.fillStyle = depth;
        c.beginPath();
        c.arc(cx, cy, radius, 0, TURN);
        c.fill();

        const spin = (image: HTMLCanvasElement, turn: number, scale: number) => {
          c.save();
          c.translate(cx, cy);
          c.rotate(turn);
          const span = (radius / RING_AT) * scale;
          c.drawImage(image, -span, -span, span * 2, span * 2);
          c.restore();
        };
        // Different speeds make the petals look like they are flowing
        spin(vortex.arms, -time * 1.7, 1);
        spin(vortex.ring, -time * 0.8, 1);
      }

      // Loose petals stay a moment after the portal has closed
      const orbit = Math.max(radius, rest * 0.35);
      const present = clamp(Math.max(state.size * 3, state.dust));
      for (const s of dust) {
        const a = s.angle - time * s.speed;
        const d = orbit * s.orbit * (1 + 0.04 * Math.sin(time * 2 + s.phase));
        drawPetal(
          c,
          s.sprite,
          cx + Math.cos(a) * d,
          cy + Math.sin(a) * d,
          s.size,
          a + s.phase,
          s.phase + time * 2,
          present * (0.4 + 0.6 * Math.abs(Math.sin(time * 3 + s.phase))),
        );
      }
      for (const petal of petals) {
        const a = petal.angle - time * petal.speed;
        const d = orbit * petal.orbit;
        drawPetal(
          c,
          petal.sprite,
          cx + Math.cos(a) * d,
          cy + Math.sin(a) * d,
          petal.size * clamp(0.35 + state.size) * (1 + state.zoom),
          a + time * petal.spin,
          petal.phase + time * petal.spin,
          present,
        );
      }

      if (state.storm > 0) {
        for (const petal of storm) {
          const a = petal.angle - time * 1.4;
          const d = petal.orbit * reach * (0.35 + state.zoom * 0.75);
          drawPetal(
            c,
            petal.sprite,
            cx + Math.cos(a) * d,
            cy + Math.sin(a) * d,
            petal.size,
            a + time * petal.spin,
            time * petal.spin,
            state.storm,
          );
        }
      }
    };

    const resize = () => ({ context, width, height } = fitCanvas(canvas));
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // The page always appears, even if animation frames stall.
    const watchdog = window.setTimeout(onDone, 11000);

    const timeline = gsap.timeline({ onComplete: onDone });
    timeline
      // A small ring appears, then opens
      .to(state, { size: 0.16, duration: 0.8, ease: "sine.out" }, 0.3)
      .to(state, { size: 1, duration: 1.1, ease: "back.out(1.3)" }, 1.1)
      .to(".sakura-portal__title", { opacity: 1, y: 0, duration: 0.6 }, 1.9)
      .to(".sakura-portal__title, .sakura-portal__skip", { opacity: 0, duration: 0.3 }, 3.6)
      // Rush through it in a burst of petals
      .to(state, { zoom: 1, duration: 1.0, ease: "power3.in" }, 3.7)
      .to(state, { storm: 1, duration: 0.45, ease: "power2.in" }, 4.35)
      .set(state, { backdrop: 0 }, 4.85)
      .to(state, { storm: 0, duration: 0.6, ease: "power1.out" }, 4.95)
      // Come out the other side: the portal shrinks away over the page
      .to(state, { zoom: 0, size: 0, duration: 1.4, ease: "power2.inOut" }, 5.4)
      .fromTo(state, { dust: 1 }, { dust: 0, duration: 0.7, immediateRender: false }, 6.5);

    skipRef.current = onDone;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") skipRef.current();
    };

    draw(0, 0);
    root.classList.add("is-running");
    gsap.ticker.add(draw);
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", onKey);

    return () => {
      window.clearTimeout(watchdog);
      timeline.revert();
      gsap.ticker.remove(draw);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKey);
      root.classList.remove("is-running");
      document.body.style.overflow = previousOverflow;
    };
  }, [onDone]);

  return (
    <div className="sakura-portal" ref={rootRef} aria-label="Sakura portal">
      <canvas ref={canvasRef} aria-hidden="true" />
      <p className="sakura-portal__title">EVERY STORY BLOOMS</p>
      <button type="button" className="sakura-portal__skip" onClick={() => skipRef.current()}>
        Skip intro ↗
      </button>
    </div>
  );
}
