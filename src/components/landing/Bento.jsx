import React from "react";
import { GITHUB_URL } from "./Header";

export default function Bento({ onTour, onAnalytics }) {
  return (
    <section id="counter" className="lp-band lp-band-gray" aria-labelledby="lp-bento-title">
      <div className="lp-wrap">
        <h2 id="lp-bento-title" className="lp-h2" data-reveal>
          Made for the counter.
          <br />
          <span className="lp-muted">Not the boardroom.</span>
        </h2>

        <div className="lp-bento">
          <article className="lp-tile lp-tile-wide lp-tile-dark" data-reveal>
            <div className="lp-tile-copy">
              <h3>Installs like an app.</h3>
              <p>
                Add ELY.pos to your iPad&apos;s home screen. It opens full-screen, starts fast, and
                keeps the checkout buttons where your thumbs expect them.
              </p>
            </div>
            <div className="lp-appicon" aria-hidden="true">
              <img src="/icon-192.png" alt="" width="96" height="96" />
              <span>ELY.pos</span>
            </div>
          </article>

          <article className="lp-tile" data-reveal style={{ "--d": "70ms" }}>
            <h3>Every tablet, in sync.</h3>
            <p>Sales, prices and deliveries update across all your devices in real time.</p>
            <div className="lp-sync" aria-hidden="true">
              <i />
              <span />
              <i />
            </div>
          </article>

          <article className="lp-tile" data-reveal>
            <h3>Prices change daily. So can you.</h3>
            <p>Update this morning&apos;s market prices per kilo or per piece in a few taps.</p>
            <div className="lp-price" aria-hidden="true">
              <span>Sweet Mango</span>
              <s>₱150.00</s>
              <b>₱160.00 / kg</b>
            </div>
          </article>

          <article className="lp-tile" data-reveal style={{ "--d": "70ms" }}>
            <h3>Learn it in one shift.</h3>
            <p>A guided tour walks a new cashier through every screen, step by step.</p>
            <button type="button" className="lp-link" onClick={onTour}>
              Take the tour <span aria-hidden="true">›</span>
            </button>
          </article>

          <article className="lp-tile" data-reveal style={{ "--d": "140ms" }}>
            <h3>See how the day went.</h3>
            <p>Sales, best sellers and payment methods, ready when you close the stall.</p>
            <button type="button" className="lp-link" onClick={onAnalytics}>
              Preview the dashboard <span aria-hidden="true">›</span>
            </button>
          </article>

          <article className="lp-tile lp-tile-wide" data-reveal>
            <div className="lp-tile-copy">
              <h3>Open, from the first line.</h3>
              <p>
                Built with React and Firebase, and every line is on GitHub. Each store&apos;s data
                is kept separate, and the demo runs in its own sandbox.
              </p>
            </div>
            <a className="lp-link" href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
              View the source <span aria-hidden="true">›</span>
            </a>
          </article>
        </div>
      </div>
    </section>
  );
}
