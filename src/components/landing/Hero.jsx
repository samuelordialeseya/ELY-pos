import React, { useEffect, useRef } from "react";
import RegisterMock, { DeviceFrame } from "./DeviceMock";
import { gsap, prefersReducedMotion } from "./motion";

export default function Hero({ onDemo, onAuth }) {
  const root = useRef(null);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".lp-hero-copy > *",
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.9, stagger: 0.08, ease: "power3.out" }
      );
      gsap.fromTo(
        ".lp-hero-device",
        { opacity: 0, y: 48 },
        { opacity: 1, y: 0, duration: 1.2, delay: 0.25, ease: "power3.out" }
      );
      // The tablet settles flat and full-size as you scroll into it.
      gsap.fromTo(
        ".lp-hero-device .lp-device",
        { rotateX: 14, scale: 0.9 },
        {
          rotateX: 0,
          scale: 1,
          ease: "none",
          scrollTrigger: {
            trigger: ".lp-hero-device",
            start: "top 90%",
            end: "top 22%",
            scrub: 0.6
          }
        }
      );
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section className="lp-hero" ref={root}>
      <div className="lp-hero-copy">
        <p className="lp-kicker">ELY.pos for iPad</p>
        <h1>
          The register built
          <br /> for fresh produce.
        </h1>
        <p className="lp-hero-sub">
          Weigh it, ring it up, and send the receipt in seconds. Kilos, pieces and tali on one
          ticket, with no extra hardware.
        </p>
        <div className="lp-hero-ctas">
          <button type="button" className="lp-pill" onClick={onDemo}>
            Try the demo
          </button>
          <button type="button" className="lp-link" onClick={onAuth}>
            Sign in <span aria-hidden="true">›</span>
          </button>
        </div>
      </div>

      <div className="lp-hero-device">
        <DeviceFrame>
          <RegisterMock />
        </DeviceFrame>
      </div>
    </section>
  );
}
