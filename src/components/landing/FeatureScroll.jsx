import React, { useEffect, useRef, useState } from "react";
import { DeviceFrame } from "./DeviceMock";

/* ───────── Mock screens (decoration, sized in em) ───────── */

function WeighScreen() {
  return (
    <div className="s-weigh">
      <div className="s-weigh-item">
        <span className="m-dot root" />
        <div>
          <b>Sibuyas Pula (Red Onion)</b>
          <small>₱140.00 / kg</small>
        </div>
      </div>
      <div className="s-weigh-read">
        <span>0.650</span>
        <small>kg</small>
      </div>
      <div className="s-weigh-total">
        <span>0.650 kg × ₱140.00</span>
        <b>₱91.00</b>
      </div>
      <div className="s-units">
        <span className="is-on">kg</span>
        <span>pc</span>
        <span>pack</span>
        <span>tali</span>
      </div>
      <div className="s-keys">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((k) => (
          <span key={k}>{k}</span>
        ))}
      </div>
      <div className="s-add">Add to sale</div>
    </div>
  );
}

function UndoScreen() {
  return (
    <div className="s-undo">
      <div className="s-undo-done">
        <span className="s-check">✓</span>
        <b>Sale complete</b>
        <span>Maria Santos · ₱382.00 · Cash</span>
      </div>
      <div className="s-undo-ghost">
        <i />
        <i />
        <i />
      </div>
      <div className="s-toast">
        <span>Sale saved. Cart cleared.</span>
        <b>Undo</b>
        <i className="s-toast-bar" />
      </div>
    </div>
  );
}

function ReceiptScreen() {
  return (
    <div className="s-receipt-wrap">
      <div className="s-receipt">
        <b className="s-r-store">Ely&apos;s Fresh Fruits &amp; Veggies</b>
        <span className="s-r-meta">Order #1048 · Dec 10, 8:42 AM</span>
        <div className="s-r-lines">
          <div>
            <span>Broccoli · 0.75 kg</span>
            <span>₱165.00</span>
          </div>
          <div>
            <span>Seedless Watermelon · 2.10 kg</span>
            <span>₱136.50</span>
          </div>
          <div>
            <span>Navel Orange · 4 pc</span>
            <span>₱120.00</span>
          </div>
        </div>
        <div className="s-r-total">
          <span>Total</span>
          <b>₱421.50</b>
        </div>
        <span className="s-r-thanks">Salamat po!</span>
      </div>
      <div className="s-share">
        <span>Messenger</span>
        <span>Viber</span>
        <span>Save image</span>
      </div>
    </div>
  );
}

function ManifestScreen() {
  const groups = [
    {
      phase: "Phase 1",
      stops: [
        { who: "Elena Reyes", where: "Blk 4 Lot 12", cod: "₱740.00", done: true },
        { who: "Juan Dela Cruz", where: "Blk 7 Lot 3", cod: "₱333.00", done: true }
      ]
    },
    {
      phase: "Phase 4",
      stops: [{ who: "Marco Villanueva", where: "Unit 3B, Mabini St.", cod: "₱545.00" }]
    }
  ];
  return (
    <div className="s-manifest">
      <div className="s-m-head">
        <b>Today&apos;s deliveries</b>
        <span>3 stops · ₱1,618.00 to collect</span>
      </div>
      {groups.map((g) => (
        <div className="s-m-group" key={g.phase}>
          <small>{g.phase}</small>
          {g.stops.map((s) => (
            <div className="s-m-stop" key={s.who}>
              <div>
                <b>{s.who}</b>
                <span>{s.where}</span>
              </div>
              <div className="s-m-right">
                <span className={`s-m-status${s.done ? " is-done" : ""}`}>
                  {s.done ? "Delivered" : "On the way"}
                </span>
                <b>{s.cod}</b>
              </div>
            </div>
          ))}
        </div>
      ))}
      <div className="s-add">Send rider sheet</div>
    </div>
  );
}

const STEPS = [
  {
    title: "Weigh it. Tap it. Done.",
    body: "Type the reading from your scale and ELY.pos does the math to the centavo. Kilos, pieces, packs and tali sit on the same ticket.",
    Screen: WeighScreen
  },
  {
    title: "Mistakes undo themselves.",
    body: "Tapped Complete too soon? For five seconds after every sale, one tap brings the whole cart back, customer and all.",
    Screen: UndoScreen
  },
  {
    title: "Receipts that fit in a chat.",
    body: "Every sale becomes a clean receipt image you can send over Messenger or Viber. No paper, no printer.",
    Screen: ReceiptScreen
  },
  {
    title: "Deliveries, sorted by street.",
    body: "Today's delivery orders become one rider sheet, grouped by subdivision phase, with the cash to collect at every stop.",
    Screen: ManifestScreen
  }
];

export default function FeatureScroll() {
  const [active, setActive] = useState(0);
  const stepsRef = useRef([]);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(Number(e.target.dataset.i));
        });
      },
      // A thin band across the middle of the viewport decides which step is "current".
      { rootMargin: "-45% 0px -45% 0px" }
    );
    stepsRef.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <section id="features" className="lp-band" aria-labelledby="lp-ft-title">
      <div className="lp-wrap">
        <h2 id="lp-ft-title" className="lp-h2 lp-center" data-reveal>
          Everything the counter needs.
          <br />
          <span className="lp-muted">Nothing it doesn&apos;t.</span>
        </h2>

        <div className="lp-story">
          <ol className="lp-story-steps">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                ref={(el) => {
                  stepsRef.current[i] = el;
                }}
                data-i={i}
                className={`lp-step${i === active ? " is-active" : ""}`}
              >
                <span className="lp-step-num">0{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
                <div className="lp-step-device">
                  <DeviceFrame className="lp-device-sm">
                    <s.Screen />
                  </DeviceFrame>
                </div>
              </li>
            ))}
          </ol>

          <div className="lp-story-stage">
            <DeviceFrame className="lp-device-sm">
              {STEPS.map((s, i) => (
                <div key={s.title} className={`lp-panel${i === active ? " is-active" : ""}`}>
                  <s.Screen />
                </div>
              ))}
            </DeviceFrame>
          </div>
        </div>
      </div>
    </section>
  );
}
