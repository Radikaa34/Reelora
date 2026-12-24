"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import type { PortalScene as PortalSceneType } from "./PortalScene";
import {
  createPortalTimeline,
  createReducedTimeline,
  initialPortalParams,
} from "./portalAnimations";
import "./portal.css";

/* ───────────────────────────── context ───────────────────────────── */

type PortalContextValue = {
  /**
   * Start the portal transition towards `href`.
   * Returns true when the transition is running (or already was),
   * false when no provider is mounted (caller should navigate normally).
   */
  start: (href: string) => boolean;
  /** Warm up the (lazy) Three.js chunk, e.g. when the login page mounts. */
  preload: () => void;
  /** True while the transition is on screen. */
  active: boolean;
};

const PortalContext = createContext<PortalContextValue>({
  start: () => false,
  preload: () => {},
  active: false,
});

export const usePortalTransition = () => useContext(PortalContext);

/* ───────────────────────────── helpers ───────────────────────────── */

/** Resolves once the browser URL shows `href` (or after a safety timeout). */
function waitForPath(href: string, timeoutMs = 6000): Promise<void> {
  const target = new URL(href, window.location.origin).pathname;
  return new Promise((resolve) => {
    const startedAt = performance.now();
    const check = () => {
      if (
        window.location.pathname === target ||
        performance.now() - startedAt > timeoutMs
      ) {
        resolve();
      } else {
        window.setTimeout(check, 50);
      }
    };
    check();
  });
}

/* ───────────────────────────── overlay ───────────────────────────── */

type OverlayProps = {
  href: string;
  navigate: (href: string) => Promise<void>;
  onDone: () => void;
};

function PortalOverlay({ href, navigate, onDone }: OverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const vignetteRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let scene: PortalSceneType | null = null;
    let timeline: gsap.core.Timeline | null = null;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const params = initialPortalParams();
    const targets = {
      backdrop: backdropRef.current,
      glow: glowRef.current,
      flash: flashRef.current,
      vignette: vignetteRef.current,
      canvasWrap: canvasWrapRef.current,
    };

    // Lock page scroll while the portal is on screen
    const html = document.documentElement;
    const previousOverflow = html.style.overflow;
    html.style.overflow = "hidden";

    const onNavigate = () => {
      navigate(href);
      return waitForPath(href);
    };

    async function boot() {
      let withWebGL = !reduced;

      if (withWebGL && canvasWrapRef.current) {
        try {
          const mod = await import("./PortalScene");
          if (cancelled) return;
          scene = new mod.PortalScene(canvasWrapRef.current, params);
        } catch {
          // WebGL unavailable / failed – use the calm fallback instead
          scene = null;
          withWebGL = false;
        }
      } else {
        withWebGL = false;
      }

      if (cancelled) return;

      timeline = withWebGL
        ? createPortalTimeline({
            params,
            targets,
            onNavigate,
            onComplete: onDone,
            allowBlur: window.innerWidth >= 768,
          })
        : createReducedTimeline({ targets, onNavigate, onComplete: onDone });
    }

    boot();

    return () => {
      cancelled = true;
      timeline?.kill();
      scene?.dispose();
      gsap.killTweensOf(Object.values(targets).filter(Boolean));
      html.style.overflow = previousOverflow;
    };
  }, [href, navigate, onDone]);

  return (
    <div
      ref={rootRef}
      className="portal-overlay"
      role="status"
      aria-live="polite"
      aria-label="Entering Reelora"
    >
      <div ref={backdropRef} className="portal-backdrop" />
      <div ref={glowRef} className="portal-glow" />
      <div ref={canvasWrapRef} className="portal-canvas-wrap" />
      <div ref={vignetteRef} className="portal-vignette" />
      <div ref={flashRef} className="portal-flash" />
    </div>
  );
}

/* ───────────────────────────── provider ───────────────────────────── */

export function PortalTransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [href, setHref] = useState<string | null>(null);
  const activeRef = useRef(false);

  const start = useCallback((target: string) => {
    if (activeRef.current) return true; // already running – ignore duplicates
    activeRef.current = true;
    setHref(target);
    return true;
  }, []);

  const preload = useCallback(() => {
    // Fire and forget – the module is cached for the real run.
    import("./PortalScene").catch(() => {});
  }, []);

  const navigate = useCallback(
    async (target: string) => {
      router.replace(target);
    },
    [router]
  );

  const done = useCallback(() => {
    activeRef.current = false;
    setHref(null);
  }, []);

  const value = useMemo<PortalContextValue>(
    () => ({ start, preload, active: href !== null }),
    [start, preload, href]
  );

  return (
    <PortalContext.Provider value={value}>
      {children}
      {href !== null && (
        <PortalOverlay href={href} navigate={navigate} onDone={done} />
      )}
    </PortalContext.Provider>
  );
}