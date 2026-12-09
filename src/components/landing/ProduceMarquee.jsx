import React, { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { DEMO_PRODUCTS } from "../../data/demoSeed";
import { gsap, ScrollTrigger, MQ } from "./motion";

const TONES = { Fruits: "fruits", Vegetables: "veg" };
const ITEMS = DEMO_PRODUCTS.slice(0, 18).map((p) => ({
  id: p.id,
  name: p.name,
  price: `₱${Number(p.price).toFixed(2)} / ${p.unit}`,
  tone: TONES[p.category] || "roots"
}));

function Row({ hidden }) {
  return (
    <ul className="lp-marquee-row" aria-hidden={hidden || undefined}>
      {ITEMS.map((it) => (
        <li key={it.id} className="lp-marquee-item">
          <i className={`lp-dot tone-${it.tone}`} />
          <strong>{it.name}</strong>
          <span>{it.price}</span>
        </li>
      ))}
    </ul>
  );
}

export default function ProduceMarquee() {
  const root = useRef(null);
  const track = useRef(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ, (ctx) => {
        if (ctx.conditions.reduce) return undefined;

        let x = 0;
        let dir = -1;
        let boost = 0;
        const skewTo = gsap.quickTo(track.current, "skewX", { duration: 0.4, ease: "power3" });

        const tick = (_t, dt) => {
          const half = track.current.scrollWidth / 2;
          if (!half) return;
          x += dir * (45 + boost) * (dt / 1000);
          boost *= 0.92;
          if (x <= -half) x += half;
          if (x > 0) x -= half;
          gsap.set(track.current, { x });
        };

        const st = ScrollTrigger.create({
          trigger: root.current,
          start: "top bottom",
          end: "bottom top",
          onToggle: (self) => {
            if (self.isActive) gsap.ticker.add(tick);
            else gsap.ticker.remove(tick);
          },
          onUpdate: (self) => {
            const v = self.getVelocity();
            if (Math.abs(v) > 20) dir = v > 0 ? -1 : 1;
            boost = Math.min(Math.abs(v) / 5, 420);
            skewTo(gsap.utils.clamp(-8, 8, -v / 250));
          }
        });

        return () => {
          gsap.ticker.remove(tick);
          st.kill();
        };
      });
      return () => mm.revert();
    },
    { scope: root }
  );

  return (
    <section className="lp-marquee" ref={root} aria-label="Sample catalog items">
      <div className="lp-marquee-track" ref={track}>
        <Row />
        <Row hidden />
      </div>
    </section>
  );
}
