import gsap from "gsap";

/**
 * Values the GSAP timeline animates. PortalScene reads them every frame.
 *
 * size    0..2   0.14 = small ring, 1 = fully open portal, 2 = covers the whole viewport
 * form    0..1   particles gather + ring brightens (stage 2)
 * spin    n      swirl speed multiplier
 * warp    0..1   light streaks while travelling through the portal
 * camZ / fov     camera push-in
 * linger  0..1   closing stage: most particles vanish, a few drift away
 * fade    0..1   final fade-out of remaining particles
 */
export type PortalParams = {
  size: number;
  form: number;
  spin: number;
  warp: number;
  camZ: number;
  fov: number;
  roll: number;
  linger: number;
  fade: number;
  bloom: number;
};

export const initialPortalParams = (): PortalParams => ({
  size: 0.14,
  form: 0,
  spin: 1,
  warp: 0,
  camZ: 7,
  fov: 50,
  roll: 0,
  linger: 0,
  fade: 0,
  bloom: 0,
});

export type PortalTargets = {
  backdrop: HTMLElement | null;
  glow: HTMLElement | null;
  flash: HTMLElement | null;
  vignette: HTMLElement | null;
  canvasWrap: HTMLElement | null;
};

type Options = {
  params: PortalParams;
  targets: PortalTargets;
  /** Called at the flash peak. Navigates and resolves once the new route is on screen. */
  onNavigate: () => Promise<void>;
  onComplete: () => void;
  /** Disable the CSS blur on small / weak devices. */
  allowBlur: boolean;
};

/**
 * Full cinematic timeline.
 * Stage 2 formation → Stage 3 opening → Stage 4 entering → flash →
 * (pause for navigation) → Stage 5 arrival / portal closes.
 */
export function createPortalTimeline({
  params: p,
  targets: t,
  onNavigate,
  onComplete,
  allowBlur,
}: Options): gsap.core.Timeline {
  const tl = gsap.timeline({ onComplete });

  /* ───────── Stage 2 – Portal formation (0 → 1.3s) ───────── */
  tl.to(t.backdrop, { opacity: 0.55, duration: 1.0, ease: "power2.out" }, 0);
  tl.to(t.vignette, { opacity: 1, duration: 1.2, ease: "power1.out" }, 0);
  tl.to(t.glow, { opacity: 0.55, duration: 1.3, ease: "sine.inOut" }, 0.1);
  tl.to(p, { form: 1, duration: 1.3, ease: "power2.inOut" }, 0);
  tl.to(p, { bloom: 0.6, duration: 1.3, ease: "power1.in" }, 0);

  /* ───────── Stage 3 – Portal opening (1.0 → 2.6s) ───────── */
  tl.to(p, { size: 1, duration: 1.6, ease: "expo.out" }, 1.0);
  tl.to(p, { spin: 2.2, duration: 1.6, ease: "power2.inOut" }, 1.0);
  tl.to(p, { bloom: 1, duration: 1.2, ease: "power2.out" }, 1.2);
  tl.to(t.glow, { opacity: 1, scale: 1.15, duration: 1.4, ease: "power2.out" }, 1.0);
  tl.to(t.backdrop, { opacity: 0.7, duration: 1.4, ease: "sine.inOut" }, 1.2);

  /* ───────── Stage 4 – Entering the portal (2.9 → 4.5s) ───────── */
  const enter = 2.9;
  tl.to(p, { camZ: 0.6, duration: 1.7, ease: "power3.in" }, enter);
  tl.to(p, { fov: 82, duration: 1.7, ease: "power2.in" }, enter);
  tl.to(p, { size: 1.7, duration: 1.7, ease: "power2.in" }, enter);
  tl.to(p, { spin: 4.5, duration: 1.7, ease: "power2.in" }, enter);
  tl.to(p, { warp: 1, duration: 1.2, ease: "power2.in" }, enter + 0.5);
  tl.to(p, { roll: 0.14, duration: 1.7, ease: "sine.in" }, enter);
  tl.to(t.backdrop, { opacity: 1, duration: 1.0, ease: "power2.in" }, enter + 0.7);
  tl.to(t.glow, { opacity: 0, duration: 1.0, ease: "power1.in" }, enter + 0.7);

  if (allowBlur && t.canvasWrap) {
    tl.to(
      t.canvasWrap,
      { filter: "blur(2.5px) saturate(1.4)", duration: 1.5, ease: "power2.in" },
      enter + 0.2
    );
  }

  /* Purple light flash (4.2 → 4.75s) */
  tl.to(t.flash, { opacity: 1, duration: 0.45, ease: "power3.in" }, enter + 1.3);

  /* ───────── Hold on full flash: swap scene state + navigate ───────── */
  tl.add(() => {
    // Everything is hidden behind the flash – safe to reset the camera.
    p.camZ = 7;
    p.fov = 50;
    p.roll = 0;
    p.warp = 0;
    p.size = 2; // arrive with a portal that still covers the whole viewport
    p.spin = 2.2;
    gsap.set(t.backdrop, { opacity: 0 });
    gsap.set(t.glow, { opacity: 0 });
    gsap.set(t.vignette, { opacity: 0 });
    if (t.canvasWrap) gsap.set(t.canvasWrap, { filter: "none" });

    tl.pause();
    onNavigate().finally(() => {
      // Tiny settle delay so the dashboard has painted beneath us.
      gsap.delayedCall(0.25, () => tl.resume());
    });
  }, enter + 1.75);

  /* ───────── Stage 5 – Dashboard arrival (portal shrinks + closes) ───────── */
  const arrive = ">";
  tl.to(t.flash, { opacity: 0, duration: 0.55, ease: "power2.out" }, arrive);
  tl.to(p, { size: 0.0, duration: 1.5, ease: "power3.inOut" }, "<0.15");
  tl.to(p, { spin: 1.2, duration: 1.5, ease: "power2.out" }, "<");
  tl.to(p, { linger: 1, duration: 1.0, ease: "power1.out" }, "<0.2");
  tl.to(p, { bloom: 0.2, duration: 1.4, ease: "power2.out" }, "<");
  tl.to(p, { fade: 1, duration: 1.0, ease: "power1.inOut" }, ">-0.2");

  return tl;
}

/** Reduced-motion version: gentle violet fade, no motion, no WebGL. */
export function createReducedTimeline({
  targets: t,
  onNavigate,
  onComplete,
}: Pick<Options, "targets" | "onNavigate" | "onComplete">): gsap.core.Timeline {
  const tl = gsap.timeline({ onComplete });

  tl.to(t.backdrop, { opacity: 1, duration: 0.45, ease: "power1.out" });
  tl.add(() => {
    tl.pause();
    onNavigate().finally(() => {
      gsap.delayedCall(0.15, () => tl.resume());
    });
  });
  tl.to(t.backdrop, { opacity: 0, duration: 0.5, ease: "power1.inOut" });

  return tl;
}