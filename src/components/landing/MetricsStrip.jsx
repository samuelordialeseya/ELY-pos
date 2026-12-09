import React, { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, ScrollTrigger, MQ, countTween } from "./motion";

const METRICS = [
  { to: 0.01, dec: 2, pre: "₱", suf: "", text: "₱0.01", label: "Exact centavo math across kg, piece, pack & tali units" },
  { to: 100, dec: 0, pre: "< ", suf: "ms", text: "< 100ms", label: "Local cart persistence & zero-keyboard touch numpad" },
  { to: 2, dec: 0, pre: "", suf: "× PNG", text: "2× PNG", label: "Instant thermal receipt cards for Messenger, Viber & AirDrop" },
  { to: 1, dec: 0, pre: "", suf: "-Click", text: "1-Click", label: "Batch neighborhood delivery manifest & COD summary" }
];

export default function MetricsStrip() {
  const root = useRef(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ, (ctx) => {
        if (ctx.conditions.reduce) return;

        const items = gsap.utils.toArray(".lp-metric-item");
        gsap.set(items, { opacity: 0, y: 28 });
        gsap.set(".lp-metric-rule", { scaleX: 0, transformOrigin: "left center" });

        ScrollTrigger.create({
          trigger: root.current,
          start: "top 88%",
          once: true,
          onEnter: () => {
            gsap.to(items, { opacity: 1, y: 0, duration: 0.7, stagger: 0.1, ease: "power3.out" });
            gsap.to(".lp-metric-rule", { scaleX: 1, duration: 0.9, stagger: 0.1, ease: "power3.inOut" });
            gsap.utils.toArray(".lp-count").forEach((el, i) => {
              countTween(el, { duration: 1.4, delay: 0.1 * i });
            });
          }
        });
      });
      return () => mm.revert();
    },
    { scope: root }
  );

  return (
    <section className="lp-metrics-strip" aria-label="Operational Capabilities" ref={root}>
      <div className="lp-metrics-grid">
        {METRICS.map((m) => (
          <div className="lp-metric-item" key={m.text}>
            <span className="lp-metric-rule" aria-hidden="true" />
            <span
              className="lp-metric-value lp-count"
              data-to={m.to}
              data-dec={m.dec}
              data-pre={m.pre}
              data-suf={m.suf}
            >
              {m.text}
            </span>
            <span className="lp-metric-label">{m.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
