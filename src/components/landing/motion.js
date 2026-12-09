import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

/** Media queries shared by every landing section (used with gsap.matchMedia). */
export const MQ = {
  desktop: "(min-width: 960px)",
  mobile: "(max-width: 959px)",
  fine: "(hover: hover) and (pointer: fine)",
  reduce: "(prefers-reduced-motion: reduce)"
};

/**
 * Tween a numeric label from 0 to its final value.
 * The element's own text is the final value in the markup (no-JS / reduced-motion
 * safe); data-to / data-dec / data-pre / data-suf describe how to rebuild it.
 */
export function countTween(el, vars = {}) {
  const to = parseFloat(el.dataset.to);
  const dec = parseInt(el.dataset.dec || "0", 10);
  const pre = el.dataset.pre || "";
  const suf = el.dataset.suf || "";
  const fmt = (v) =>
    pre +
    v.toLocaleString("en-PH", { minimumFractionDigits: dec, maximumFractionDigits: dec }) +
    suf;
  const state = { v: 0 };
  el.textContent = fmt(0);
  return gsap.to(state, {
    v: to,
    duration: 1,
    ease: "power2.out",
    ...vars,
    onUpdate: () => {
      el.textContent = fmt(state.v);
    }
  });
}
