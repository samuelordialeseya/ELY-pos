import React from "react";
import { GithubLogo, ArrowSquareOut } from "@phosphor-icons/react";

export default function LandingFooter({ onTour, scrollToTarget }) {
  return (
    <footer className="lp-footer" data-reveal>
      <div className="lp-footer-inner">
        <div className="lp-footer-brand">
          <img src="/landing-logo.png" alt="ELY.pos" className="lp-footer-logo" width="36" height="36" />
          <div>
            <span className="lp-footer-title">ELY.pos</span>
            <p className="lp-footer-tagline">
              Point of Sale &amp; Catalog Management System · Built for Ely&apos;s Fresh Fruits &amp;
              Veggies (Est. 2021)
            </p>
          </div>
        </div>

        <div className="lp-footer-links">
          <button type="button" className="lp-footer-link" onClick={() => scrollToTarget("features")}>
            Workflow
          </button>
          <button type="button" className="lp-footer-link" onClick={() => scrollToTarget("architecture")}>
            Architecture
          </button>
          <button type="button" className="lp-footer-link" onClick={onTour}>
            Guided Tour
          </button>
          <a
            href="https://github.com/samuelordialeseya/ely-pos"
            target="_blank"
            rel="noopener noreferrer"
            className="lp-footer-link"
          >
            <GithubLogo size={15} weight="bold" />
            <span>GitHub</span>
            <ArrowSquareOut size={12} weight="bold" />
          </a>
          <span className="lp-footer-version">v2.0 Terminal</span>
        </div>
      </div>
    </footer>
  );
}
