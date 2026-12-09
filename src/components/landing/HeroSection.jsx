import React, { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { CheckCircle } from "@phosphor-icons/react";
import ButtonIcon from "../common/ButtonIcon";
import { gsap, MQ } from "./motion";

const LINE_1 = "The Fast, Touch-First POS for".split(" ");
const LINE_2 = "Fresh Produce & Small Retail".split(" ");

function Words({ words, className = "" }) {
  return words.map((w, i) => (
    <React.Fragment key={`${w}-${i}`}>
      <span className="lp-word">
        <span className={`lp-word-inner ${className}`}>{w}</span>
      </span>
      {i < words.length - 1 ? " " : ""}
    </React.Fragment>
  ));
}

const CHIPS = [
  { cls: "chip-a", depth: 1.0, label: "0.65 kg × ₱140.00", sub: "Red Onion" },
  { cls: "chip-b", depth: 1.6, label: "₱91.00", sub: "Line total" },
  { cls: "chip-c", depth: 0.7, label: "Receipt #1048", sub: "PNG ready" },
  { cls: "chip-d", depth: 1.3, label: "Out for Delivery", sub: "Mabini St." }
];

export default function HeroSection({ onDemo, onAuth }) {
  const root = useRef(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ, (ctx) => {
        const { reduce, fine, desktop } = ctx.conditions;
        if (reduce) return undefined;

        const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
        intro
          .fromTo(".lp-word-inner", { yPercent: 115 }, { yPercent: 0, duration: 0.9, stagger: 0.045 })
          .fromTo(
            ".lp-hero-fade",
            { opacity: 0, y: 24 },
            { opacity: 1, y: 0, duration: 0.7, stagger: 0.1 },
            "-=0.55"
          )
          .fromTo(
            ".lp-hero-media",
            { opacity: 0, scale: 0.92, y: 30 },
            { opacity: 1, scale: 1, y: 0, duration: 1.1 },
            0.15
          )
          .fromTo(
            ".lp-chip",
            { opacity: 0, scale: 0.6, y: 20 },
            { opacity: 1, scale: 1, y: 0, duration: 0.7, stagger: 0.12, ease: "back.out(1.6)" },
            "-=0.6"
          );

        // Scroll-through: image and chips separate as the hero leaves.
        const scrub = { trigger: root.current, start: "top top", end: "bottom top", scrub: true };
        gsap.to(".lp-hero-img", { scale: 1.1, yPercent: 6, ease: "none", scrollTrigger: scrub });
        gsap.utils.toArray(".lp-chip").forEach((chip) => {
          gsap.to(chip, {
            yPercent: -60 * Number(chip.dataset.depth),
            ease: "none",
            scrollTrigger: scrub
          });
        });
        gsap.to(".hero-content", {
          yPercent: desktop ? -10 : -4,
          opacity: 0.15,
          ease: "none",
          scrollTrigger: { ...scrub, start: "top top", end: "70% top" }
        });

        // Pointer depth (mouse only).
        if (fine && desktop) {
          const el = root.current;
          const movers = gsap.utils.toArray(".lp-chip-pos").map((chip) => ({
            x: gsap.quickTo(chip, "x", { duration: 0.8, ease: "power3" }),
            y: gsap.quickTo(chip, "y", { duration: 0.8, ease: "power3" }),
            d: Number(chip.dataset.depth)
          }));
          const imgX = gsap.quickTo(".lp-hero-media", "rotationY", { duration: 1, ease: "power3" });
          const imgY = gsap.quickTo(".lp-hero-media", "rotationX", { duration: 1, ease: "power3" });
          const onMove = (e) => {
            const r = el.getBoundingClientRect();
            const nx = (e.clientX - r.left) / r.width - 0.5;
            const ny = (e.clientY - r.top) / r.height - 0.5;
            movers.forEach((m) => {
              m.x(nx * 36 * m.d);
              m.y(ny * 28 * m.d);
            });
            imgX(nx * 6);
            imgY(-ny * 5);
          };
          const onLeave = () => {
            movers.forEach((m) => {
              m.x(0);
              m.y(0);
            });
            imgX(0);
            imgY(0);
          };
          el.addEventListener("pointermove", onMove);
          el.addEventListener("pointerleave", onLeave);
          return () => {
            el.removeEventListener("pointermove", onMove);
            el.removeEventListener("pointerleave", onLeave);
          };
        }
        return undefined;
      });
      return () => mm.revert();
    },
    { scope: root }
  );

  return (
    <section className="landing-hero" ref={root}>
      <div className="lp-hero-glow" aria-hidden="true" />
      <div className="lp-hero-grid">
        <div className="hero-content">
          <h1 className="hero-title">
            <span className="hero-title-row">
              <Words words={LINE_1} />
            </span>{" "}
            <span className="hero-title-row">
              <Words words={LINE_2} className="hero-gradient-text" />
            </span>
          </h1>

          <p className="hero-subtitle lp-hero-fade">
            Designed for high-speed counter checkouts, fractional weight scale calculations,
            dual per-kg and per-piece catalog pricing, and 1-click rider delivery dispatching.
            Zero lag, zero clutter.
          </p>

          <div className="hero-cta-group lp-hero-fade">
            <button type="button" className="hero-launch-pill" onClick={onDemo} title="Launch demo">
              <span className="hero-pill-badge">
                <ButtonIcon name="sparkle" size={16} color="#0284c7" />
                <span>Launch demo</span>
              </span>
              <span className="hero-pill-arrow-btn" aria-hidden="true">
                <ButtonIcon name="arrowRight" size={15} color="#ffffff" />
              </span>
            </button>

            <button type="button" className="hero-btn-secondary" onClick={onAuth}>
              <ButtonIcon name="storefront" size={17} color="#0f172a" />
              <span>Register Store / Sign In</span>
            </button>
          </div>

          <div className="hero-perks lp-hero-fade">
            {["100% Free Demo Sandbox", "Real-time Firebase Cloud Sync", "Touch & PWA Ready"].map((t) => (
              <div className="hero-perk-item" key={t}>
                <CheckCircle size={16} weight="fill" className="perk-icon" />
                <span>{t}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lp-hero-visual" aria-hidden="true">
          <div className="lp-hero-media">
            <img
              className="lp-hero-img"
              src="/hero-3d-clay-pos.jpg"
              alt=""
              width="1376"
              height="768"
              fetchPriority="high"
            />
          </div>
          {CHIPS.map((c) => (
            <div key={c.cls} className={`lp-chip-pos ${c.cls}`} data-depth={c.depth}>
              <div className="lp-chip" data-depth={c.depth}>
                <strong>{c.label}</strong>
                <span>{c.sub}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="lp-scroll-cue" aria-hidden="true">
        <span />
      </div>
    </section>
  );
}
