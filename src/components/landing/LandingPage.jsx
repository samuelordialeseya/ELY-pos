import React, { useRef } from "react";
import { useGSAP } from "@gsap/react";
import useLandingMotion from "./useLandingMotion";
import { gsap, ScrollTrigger, MQ } from "./motion";
import LandingHeader from "./LandingHeader";
import HeroSection from "./HeroSection";
import ProduceMarquee from "./ProduceMarquee";
import MetricsStrip from "./MetricsStrip";
import FeatureStory from "./FeatureStory";
import ArchitectureSection from "./ArchitectureSection";
import CtaSection from "./CtaSection";
import LandingFooter from "./LandingFooter";
import "./landing.css";

export default function LandingPage({ onOpenAuth, onLaunchDemo }) {
  const root = useRef(null);
  const { scrollToTarget } = useLandingMotion();

  const launch = (options) => () => {
    if (typeof onLaunchDemo === "function") onLaunchDemo(options);
  };
  const openAuth = () => {
    if (typeof onOpenAuth === "function") onOpenAuth();
  };

  // Generic fade-up for anything tagged data-reveal.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ, (ctx) => {
        if (ctx.conditions.reduce) return;
        const els = gsap.utils.toArray("[data-reveal]");
        gsap.set(els, { opacity: 0, y: 32 });
        ScrollTrigger.batch(els, {
          start: "top 88%",
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, { opacity: 1, y: 0, duration: 0.8, stagger: 0.1, ease: "power3.out" })
        });
      });
      return () => mm.revert();
    },
    { scope: root }
  );

  return (
    <div className="lp-root" ref={root}>
      <LandingHeader
        onAuth={openAuth}
        onDemo={launch({ withTour: false, view: "pos" })}
        onTour={launch({ withTour: true, view: "pos" })}
        scrollToTarget={scrollToTarget}
      />
      <main>
        <HeroSection onDemo={launch({ withTour: false, view: "pos" })} onAuth={openAuth} />
        <ProduceMarquee />
        <MetricsStrip />
        <FeatureStory />
        <ArchitectureSection onPreviewAnalytics={launch({ withTour: false, view: "dashboard" })} />
        <CtaSection onDemo={launch({ withTour: false, view: "pos" })} onAuth={openAuth} />
      </main>
      <LandingFooter onTour={launch({ withTour: true, view: "pos" })} scrollToTarget={scrollToTarget} />
    </div>
  );
}
