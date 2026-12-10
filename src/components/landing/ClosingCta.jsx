import React from "react";

export default function ClosingCta({ onDemo, onAuth }) {
  return (
    <section className="lp-band lp-cta" aria-labelledby="lp-cta-title">
      <div className="lp-wrap lp-center">
        <img className="lp-cta-logo" src="/landing-logo.png" alt="" width="64" height="64" data-reveal />
        <h2 id="lp-cta-title" className="lp-h2" data-reveal>
          Try it at your counter today.
        </h2>
        <p className="lp-lead" data-reveal>
          The demo runs right in your browser, stocked with real produce and sample orders. No
          sign-up needed.
        </p>
        <div className="lp-hero-ctas" data-reveal>
          <button type="button" className="lp-pill" onClick={onDemo}>
            Try the demo
          </button>
          <button type="button" className="lp-link" onClick={onAuth}>
            Sign in or create a store <span aria-hidden="true">›</span>
          </button>
        </div>
      </div>
    </section>
  );
}
