import React from "react";
import { GITHUB_URL } from "./Header";
import { scrollToSection } from "./motion";

export default function Footer({ onAuth, onTour }) {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap">
        <p className="lp-footer-note">
          ELY.pos was made for Ely&apos;s Fresh Fruits &amp; Veggies, a neighborhood produce stall
          open since 2021. Prices shown on this page are sample data.
        </p>
        <div className="lp-footer-row">
          <span>© {new Date().getFullYear()} ELY.pos</span>
          <nav aria-label="Footer">
            <button type="button" onClick={() => scrollToSection("features")}>
              Features
            </button>
            <button type="button" onClick={onTour}>
              Guided tour
            </button>
            <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
            <button type="button" onClick={onAuth}>
              Sign in
            </button>
          </nav>
        </div>
      </div>
    </footer>
  );
}
