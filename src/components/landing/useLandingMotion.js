import { useEffect, useRef, useCallback } from "react";
import Lenis from "lenis";
import { gsap, ScrollTrigger } from "./motion";

/**
 * Smooth scrolling for the landing page only.
 * Everything is torn down on unmount so the POS app (which owns its own
 * scroll containers) never inherits hijacked scrolling or stale triggers.
 */
export default function useLandingMotion() {
  const lenisRef = useRef(null);

  useEffect(() => {
    document.documentElement.classList.add("lp-no-scrollbar");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lenis = null;
    let tick = null;

    if (!reduce) {
      lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
      lenisRef.current = lenis;
      lenis.on("scroll", ScrollTrigger.update);
      tick = (time) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }

    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener("load", refresh);
    document.fonts?.ready?.then(refresh);

    return () => {
      document.documentElement.classList.remove("lp-no-scrollbar");
      window.removeEventListener("load", refresh);
      if (tick) gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis?.destroy();
      lenisRef.current = null;
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);

  const scrollToTarget = useCallback((target) => {
    const el = typeof target === "string" ? document.getElementById(target) : target;
    const lenis = lenisRef.current;
    if (lenis) {
      if (typeof target === "number" || target === 0) lenis.scrollTo(0, { duration: 1.2 });
      else if (el) lenis.scrollTo(el, { offset: -72, duration: 1.4 });
    } else if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  return { scrollToTarget };
}
