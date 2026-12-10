import React from "react";

const ITEMS = [
  { big: "₱0.01", text: "Exact to the centavo, whether you sell by the kilo, the piece, the pack or the tali." },
  { big: "5 sec", text: "From the scale reading to the cart. No calculator on the counter." },
  { big: "0", text: "Extra hardware. No barcode scanner, no receipt printer, no special scale." },
  { big: "1 tap", text: "Turns the day's deliveries into one sheet for your rider." }
];

export default function Highlights() {
  return (
    <section className="lp-band lp-band-gray" aria-labelledby="lp-hl-title">
      <div className="lp-wrap">
        <h2 id="lp-hl-title" className="lp-h2" data-reveal>
          Small stall.
          <br />
          <span className="lp-muted">Serious register.</span>
        </h2>
        <div className="lp-hl-grid">
          {ITEMS.map((it, i) => (
            <div className="lp-hl" key={it.big} data-reveal style={{ "--d": `${i * 70}ms` }}>
              <strong>{it.big}</strong>
              <p>{it.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
