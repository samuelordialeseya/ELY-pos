import React, { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { GithubLogo, ArrowSquareOut } from "@phosphor-icons/react";
import ButtonIcon from "../common/ButtonIcon";
import { gsap, ScrollTrigger, MQ } from "./motion";

const ARCH_SPECS = [
  { code: "UI CORE", name: "React 19", detail: "Modular context state with zero-lag category filtering" },
  { code: "RUNTIME", name: "Vite 7 + PWA", detail: "Installable home-screen web app with instant boot" },
  { code: "SYNC ENGINE", name: "Cloud Firestore", detail: "Real-time multi-terminal order & catalog synchronization" },
  { code: "ACCESS", name: "Firebase Auth", detail: "Multi-tenant store isolation, Google login & guest sandbox" },
  { code: "RENDERER", name: "html2canvas 2×", detail: "High-DPI PNG receipt & delivery manifest image export" },
  { code: "ONBOARDING", name: "Driver.js Tours", detail: "Interactive step-by-step cashier & owner walkthroughs" },
  { code: "ERGONOMICS", name: "100dvh Light Lock", detail: "Glare-resistant sunlit palette tuned for counter tablets" },
  { code: "PRECISION", name: "Centavo Math", detail: "Exact decimal weight multipliers without floating-point drift" }
];

const GITHUB_URL = "https://github.com/samuelordialeseya/ely-pos";

function SpecCard({ spec }) {
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  return (
    <div className="lp-spec-card" onPointerMove={onMove}>
      <span className="lp-spec-code">{spec.code}</span>
      <strong className="lp-spec-name">{spec.name}</strong>
      <p className="lp-spec-detail">{spec.detail}</p>
    </div>
  );
}

export default function ArchitectureSection({ onPreviewAnalytics }) {
  const root = useRef(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ, (ctx) => {
        if (ctx.conditions.reduce) return;
        const cards = gsap.utils.toArray(".lp-spec-card");
        gsap.set(cards, { opacity: 0, y: 36, rotateX: -8, transformPerspective: 800 });
        gsap.set(".lp-arch-intro > *", { opacity: 0, y: 24 });

        ScrollTrigger.create({
          trigger: root.current,
          start: "top 78%",
          once: true,
          onEnter: () => {
            gsap.to(".lp-arch-intro > *", { opacity: 1, y: 0, duration: 0.7, stagger: 0.1, ease: "power3.out" });
          }
        });
        ScrollTrigger.batch(cards, {
          start: "top 90%",
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, { opacity: 1, y: 0, rotateX: 0, duration: 0.7, stagger: 0.08, ease: "power3.out" })
        });
      });
      return () => mm.revert();
    },
    { scope: root }
  );

  return (
    <section id="architecture" className="lp-section lp-arch-section" ref={root}>
      <div className="lp-arch-layout">
        <div className="lp-arch-intro">
          <h2 className="lp-section-heading">
            Engineered for counter registers and low-glare reliability.
          </h2>
          <p className="lp-section-desc">
            Built on a modular React 19 + Firebase Firestore architecture that keeps the active
            register responsive even on older store tablets.
          </p>
          <div className="lp-arch-links">
            <button type="button" className="lp-btn lp-btn-secondary" onClick={onPreviewAnalytics}>
              <ButtonIcon name="chartBar" size={17} color="#0f172a" />
              <span>Preview Live Analytics</span>
            </button>
            <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className="lp-arch-github-btn">
              <GithubLogo size={17} weight="bold" />
              <span>Inspect Source on GitHub</span>
              <ArrowSquareOut size={14} weight="bold" />
            </a>
          </div>
        </div>

        <div className="lp-arch-grid">
          {ARCH_SPECS.map((spec) => (
            <SpecCard key={spec.name} spec={spec} />
          ))}
        </div>
      </div>
    </section>
  );
}
