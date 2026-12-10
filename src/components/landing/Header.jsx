import React, { useEffect, useState } from "react";
import { scrollToSection } from "./motion";

export const GITHUB_URL = "https://github.com/samuelordialeseya/ely-pos";

export default function Header({ onAuth, onDemo, onTour }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const go = (fn) => () => {
    setOpen(false);
    fn();
  };

  const links = [
    { label: "Features", run: () => scrollToSection("features") },
    { label: "Why ELY.pos", run: () => scrollToSection("counter") },
    { label: "Guided tour", run: onTour }
  ];

  return (
    <header className={`lp-nav${scrolled ? " is-scrolled" : ""}${open ? " is-open" : ""}`}>
      <div className="lp-nav-inner">
        <button type="button" className="lp-nav-brand" onClick={go(() => scrollToSection(0))}>
          <img src="/landing-logo.png" alt="" width="28" height="28" />
          <span>ELY.pos</span>
        </button>

        <nav className="lp-nav-links" aria-label="Main">
          {links.map((l) => (
            <button key={l.label} type="button" onClick={l.run}>
              {l.label}
            </button>
          ))}
          <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
        </nav>

        <div className="lp-nav-actions">
          <button type="button" className="lp-nav-signin" onClick={onAuth}>
            Sign in
          </button>
          <button type="button" className="lp-pill lp-pill-sm" onClick={onDemo}>
            Try the demo
          </button>
          <button
            type="button"
            className="lp-nav-burger"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="lp-nav-sheet"
            onClick={() => setOpen((v) => !v)}
          >
            <span />
            <span />
          </button>
        </div>
      </div>

      <div id="lp-nav-sheet" className="lp-nav-sheet" hidden={!open}>
        {links.map((l) => (
          <button key={l.label} type="button" onClick={go(l.run)}>
            {l.label}
          </button>
        ))}
        <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
          GitHub
        </a>
        <button type="button" onClick={go(onAuth)}>
          Sign in
        </button>
      </div>
    </header>
  );
}
