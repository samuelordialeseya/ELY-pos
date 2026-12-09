import React, { useEffect, useRef, useState } from "react";
import { GithubLogo, List, X } from "@phosphor-icons/react";
import ButtonIcon from "../common/ButtonIcon";

const GITHUB_URL = "https://github.com/samuelordialeseya/ely-pos";

export default function LandingHeader({ onAuth, onDemo, onTour, scrollToTarget }) {
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const progressRef = useRef(null);
  const openRef = useRef(false);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    let lastY = window.scrollY;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        setScrolled(y > 40);
        if (!openRef.current) {
          if (y > lastY && y > 160) setHidden(true);
          else if (y < lastY) setHidden(false);
        }
        lastY = y;
        if (progressRef.current) {
          progressRef.current.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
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
    { label: "Workflow", run: () => scrollToTarget("features") },
    { label: "Architecture", run: () => scrollToTarget("architecture") },
    { label: "Guided Tour", run: onTour }
  ];

  return (
    <header
      className={`lp-header${scrolled ? " is-scrolled" : ""}${hidden && !open ? " is-hidden" : ""}${open ? " is-open" : ""}`}
    >
      <div className="lp-header-inner">
        <button
          type="button"
          className="lp-brand"
          onClick={go(() => scrollToTarget(0))}
          title="ELY.pos — Back to top"
        >
          <img src="/landing-logo.png" alt="" className="lp-brand-logo" width="36" height="36" />
          <span className="lp-brand-text">
            <span className="lp-brand-name">ELY.pos</span>
            <span className="lp-brand-version">v2.0</span>
          </span>
        </button>

        <nav className="lp-nav" aria-label="Primary Navigation">
          {links.map((l) => (
            <button key={l.label} type="button" className="lp-nav-link" onClick={l.run}>
              {l.label}
            </button>
          ))}
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="lp-nav-link lp-nav-ext"
          >
            <GithubLogo size={15} weight="bold" />
            <span>GitHub</span>
          </a>
        </nav>

        <div className="lp-header-actions">
          <button type="button" className="lp-btn lp-btn-secondary lp-btn-sm lp-hide-sm" onClick={onAuth}>
            <span>Sign In</span>
          </button>
          <button type="button" className="lp-btn lp-btn-primary lp-btn-sm" onClick={onDemo}>
            <ButtonIcon name="sparkle" size={15} color="#ffffff" />
            <span>Try it out!</span>
          </button>
          <button
            type="button"
            className="lp-menu-btn"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="lp-sheet"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={20} weight="bold" /> : <List size={20} weight="bold" />}
          </button>
        </div>
      </div>

      <div className="lp-progress" aria-hidden="true">
        <span ref={progressRef} />
      </div>

      <div id="lp-sheet" className="lp-sheet" aria-hidden={!open}>
        <ul>
          {links.map((l, i) => (
            <li key={l.label} style={{ "--i": i }}>
              <button type="button" tabIndex={open ? 0 : -1} onClick={go(l.run)}>
                {l.label}
              </button>
            </li>
          ))}
          <li style={{ "--i": links.length }}>
            <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" tabIndex={open ? 0 : -1}>
              GitHub
            </a>
          </li>
          <li style={{ "--i": links.length + 1 }}>
            <button type="button" className="lp-sheet-cta" tabIndex={open ? 0 : -1} onClick={go(onAuth)}>
              Sign In
            </button>
          </li>
        </ul>
      </div>
      {open && <button type="button" className="lp-sheet-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
    </header>
  );
}
