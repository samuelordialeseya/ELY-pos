import React, { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import ButtonIcon from "../common/ButtonIcon";
import { gsap, MQ } from "./motion";

export default function CtaSection({ onDemo, onAuth }) {
  const root = useRef(null);
  const videoRef = useRef(null);

  // Play the background loop only while it is on screen (and never for reduced motion).
  useEffect(() => {
    const video = videoRef.current;
    if (!video || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.2 }
    );
    io.observe(video);
    return () => io.disconnect();
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ, (ctx) => {
        const { reduce, fine } = ctx.conditions;
        if (reduce) return undefined;

        gsap.fromTo(
          ".lp-cta-card",
          { clipPath: "inset(10% 5% round 40px)", scale: 0.96 },
          {
            clipPath: "inset(0% 0% round 24px)",
            scale: 1,
            ease: "none",
            scrollTrigger: { trigger: root.current, start: "top 95%", end: "top 40%", scrub: true }
          }
        );
        gsap.from(".lp-cta-copy > *, .lp-cta-actions", {
          opacity: 0,
          y: 28,
          duration: 0.7,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger: { trigger: root.current, start: "top 60%", once: true }
        });

        if (fine) {
          const wrap = root.current.querySelector(".lp-magnetic");
          const x = gsap.quickTo(wrap, "x", { duration: 0.5, ease: "power3" });
          const y = gsap.quickTo(wrap, "y", { duration: 0.5, ease: "power3" });
          const move = (e) => {
            const r = wrap.getBoundingClientRect();
            x((e.clientX - (r.left + r.width / 2)) * 0.25);
            y((e.clientY - (r.top + r.height / 2)) * 0.35);
          };
          const leave = () => {
            x(0);
            y(0);
          };
          wrap.addEventListener("pointermove", move);
          wrap.addEventListener("pointerleave", leave);
          return () => {
            wrap.removeEventListener("pointermove", move);
            wrap.removeEventListener("pointerleave", leave);
          };
        }
        return undefined;
      });
      return () => mm.revert();
    },
    { scope: root }
  );

  return (
    <section className="lp-cta-section" ref={root}>
      <div className="lp-cta-card">
        <video
          ref={videoRef}
          className="lp-cta-video"
          muted
          loop
          playsInline
          preload="none"
          poster="/hero-3d-clay-pos.jpg"
          aria-hidden="true"
          tabIndex={-1}
        >
          <source src="/hero-conveyor-loop.webm" type="video/webm" />
          <source src="/hero-conveyor-loop.mp4" type="video/mp4" />
        </video>
        <div className="lp-cta-veil" aria-hidden="true" />

        <div className="lp-cta-copy">
          <h2>Test the live register right in your browser.</h2>
          <p>
            Explore pre-loaded produce inventory, test fractional scale weights, export a PNG
            receipt, and inspect daily sales analytics in an isolated sandbox.
          </p>
        </div>
        <div className="lp-cta-actions">
          <span className="lp-magnetic">
            <button type="button" className="lp-btn lp-btn-primary lp-btn-lg" onClick={onDemo}>
              <ButtonIcon name="lightning" size={18} color="#ffffff" />
              <span>Try it out!</span>
              <ButtonIcon name="arrowRight" size={17} color="#ffffff" />
            </button>
          </span>
          <button type="button" className="lp-btn lp-btn-secondary lp-btn-lg" onClick={onAuth}>
            <span>Sign In</span>
          </button>
        </div>
      </div>
    </section>
  );
}
