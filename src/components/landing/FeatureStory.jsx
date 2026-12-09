import React, { createElement, useRef } from "react";
import { useGSAP } from "@gsap/react";
import { Scales, ShieldCheck, Receipt, Truck, ArrowCounterClockwise } from "@phosphor-icons/react";
import { gsap, ScrollTrigger, MQ, countTween } from "./motion";

/* ───────── Count helper for markup ───────── */
const Count = ({ to, dec = 2, pre = "₱", suf = "", children, as = "strong", className = "" }) =>
  createElement(
    as,
    { className: `lp-count ${className}`, "data-to": to, "data-dec": dec, "data-pre": pre, "data-suf": suf },
    children
  );

/* ───────── Preview screens (aria-hidden decoration) ───────── */
function TicketPreview() {
  const rows = [
    ["Root Crops", "tone-roots", "Red Onion (Sibuyas)", "0.65 kg × ₱140.00", 91],
    ["Leafy Greens", "tone-veg", "Kangkong Bundle", "3 tali × ₱20.00", 60],
    ["Fresh Fruits", "tone-fruits", "Davao Pomelo", "1.40 kg × ₱165.00", 231]
  ];
  return (
    <div className="lp-preview-box">
      {rows.map(([tag, tone, name, calc, total]) => (
        <div className="lp-preview-ticket-row lp-anim-row" key={name}>
          <div className="lp-preview-item-left">
            <span className={`lp-tag ${tone}`}>{tag}</span>
            <strong>{name}</strong>
          </div>
          <div className="lp-preview-item-right">
            <span className="lp-mono-pill">{calc}</span>
            <Count to={total} className="lp-mono-price">{`₱${total}.00`}</Count>
          </div>
        </div>
      ))}
    </div>
  );
}

function UndoPreview() {
  return (
    <div className="lp-preview-undo-wrap">
      <div className="lp-preview-undo-banner lp-anim-banner">
        <div className="lp-preview-undo-left">
          <span className="lp-undo-dot" />
          <span>
            Order for <strong>Maria Santos</strong> completed{" "}
            <Count as="em" to={382} className="lp-undo-amount">₱382.00</Count>
          </span>
        </div>
        <span className="lp-preview-undo-btn lp-anim-undo">
          <ArrowCounterClockwise size={12} weight="bold" />
          Undo Checkout
        </span>
      </div>
      <div className="lp-preview-metrics-mini lp-anim-row">
        <div>
          <span>Today&apos;s Gross Sales</span>
          <Count to={18450}>₱18,450.00</Count>
        </div>
        <div>
          <span>Completed Tickets</span>
          <Count to={47} dec={0} pre="" suf=" Orders">47 Orders</Count>
        </div>
      </div>
    </div>
  );
}

function ReceiptPreview() {
  return (
    <div className="lp-preview-receipt lp-anim-receipt">
      <div className="lp-receipt-header">
        <strong>ELY&apos;S FRESH FRUITS &amp; VEGGIES</strong>
        <span>Order #1048 · Digital Copy</span>
      </div>
      <div className="lp-receipt-lines">
        <div className="lp-anim-line">
          <span>Benguet Broccoli (0.75 kg)</span>
          <span>₱135.00</span>
        </div>
        <div className="lp-anim-line">
          <span>Seedless Grapes (1.10 kg)</span>
          <span>₱286.00</span>
        </div>
      </div>
      <div className="lp-receipt-total">
        <span>TOTAL PAID</span>
        <Count to={421}>₱421.00</Count>
      </div>
    </div>
  );
}

function ManifestPreview() {
  return (
    <div className="lp-preview-manifest">
      <div className="lp-manifest-head">
        <span>DISPATCH MANIFEST · MORNING BATCH</span>
        <Count as="span" to={1285} className="lp-manifest-sum">Total COD: ₱1,285.00</Count>
      </div>
      <div className="lp-manifest-row lp-anim-row">
        <div className="lp-manifest-Main">
          <strong>#1044 · Elena Reyes</strong>
          <span>Blk 4 Lot 12, San Isidro Village · 5 items</span>
        </div>
        <div className="lp-manifest-meta">
          <span className="lp-status-badge delivered">Delivered</span>
          <strong>₱740.00</strong>
        </div>
      </div>
      <div className="lp-manifest-row lp-anim-row">
        <div className="lp-manifest-Main">
          <strong>#1047 · Marco Villanueva</strong>
          <span>Unit 3B Mabini St. (Gate beside bakery) · 3 items</span>
        </div>
        <div className="lp-manifest-meta">
          <span className="lp-badge-swap">
            <span className="lp-status-badge pending lp-badge-from">Out for Delivery</span>
            <span className="lp-status-badge delivered lp-badge-to">Delivered</span>
          </span>
          <strong>₱545.00</strong>
        </div>
      </div>
    </div>
  );
}

function ScaleCard() {
  return (
    <div className="lp-scale" aria-hidden="true">
      <div className="lp-scale-head">
        <span className="lp-scale-live">
          <i /> Digital scale
        </span>
        <span className="lp-scale-item">Red Onion (Sibuyas)</span>
      </div>
      <div className="lp-scale-readout">
        <span className="lp-count lp-scale-weight" data-to="0.65" data-dec="3" data-pre="" data-suf="">
          0.650
        </span>
        <span className="lp-scale-unit">kg</span>
      </div>
      <div className="lp-scale-calc">
        <span>× ₱140.00 / kg</span>
        <span className="lp-count lp-scale-total" data-to="91" data-dec="2" data-pre="₱" data-suf="">
          ₱91.00
        </span>
      </div>
      <div className="lp-scale-units">
        {["kg", "pc", "pack", "tali"].map((u, i) => (
          <span key={u} className="lp-unit-chip" style={{ "--d": `${i * 2}s` }}>
            {u}
          </span>
        ))}
      </div>
      <div className="lp-scale-keys">
        {["7", "8", "9", "4", "5", "6", "1", "2", "3", ".", "0", "⌫"].map((k) => (
          <span key={k}>{k}</span>
        ))}
      </div>
    </div>
  );
}

const STEPS = [
  {
    key: "scale",
    Icon: Scales,
    tone: "tone-amber",
    title: "Dual-Unit Scale & Bundle Engine",
    body: (
      <>
        Mix fractional scale weights (<code>0.65 kg</code>) and integer counts (<code>3 tali</code>,{" "}
        <code>2 pc</code>) in a single ticket. Dedicated on-screen touch keypads prevent the iOS
        virtual keyboard from blocking the cart.
      </>
    ),
    Preview: TicketPreview
  },
  {
    key: "undo",
    Icon: ShieldCheck,
    tone: "tone-blue",
    title: "5-Second Checkout Rollback",
    body: (
      <>
        Accidental tap during a busy queue? Every completed order triggers a non-blocking rollback
        banner that restores the exact cart and customer state.
      </>
    ),
    Preview: UndoPreview
  },
  {
    key: "receipt",
    Icon: Receipt,
    tone: "tone-violet",
    title: "Graphic Thermal Receipts",
    body: (
      <>
        Render crisp 2× PNG receipt cards directly in the browser. Send itemized proof of purchase
        to neighborhood buyers over Messenger, Viber, or AirDrop.
      </>
    ),
    Preview: ReceiptPreview
  },
  {
    key: "manifest",
    Icon: Truck,
    tone: "tone-cyan",
    title: "1-Click Rider Delivery Manifests",
    body: (
      <>
        Stop losing neighborhood delivery addresses on paper scraps. Filter the day&apos;s delivery
        orders, track dispatch status, and export a formatted rider sheet with exact collections.
      </>
    ),
    Preview: ManifestPreview
  }
];

/* Adds one preview's animation to `tl` starting at `at`. */
function animatePreview(tl, el, key, at) {
  const q = (s) => gsap.utils.toArray(el.querySelectorAll(s));
  const counts = q(".lp-count");

  if (key === "scale" || key === "manifest") {
    tl.fromTo(q(".lp-anim-row"), { opacity: 0, x: 36 }, { opacity: 1, x: 0, duration: 0.5, stagger: 0.12, ease: "power3.out" }, at);
  }
  if (key === "undo") {
    tl.fromTo(q(".lp-anim-banner"), { opacity: 0, y: -28 }, { opacity: 1, y: 0, duration: 0.45, ease: "back.out(1.5)" }, at)
      .fromTo(q(".lp-anim-row"), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.4 }, at + 0.25)
      .fromTo(q(".lp-anim-undo"), { scale: 1 }, { scale: 1.12, duration: 0.2, yoyo: true, repeat: 3, ease: "sine.inOut" }, at + 0.55);
  }
  if (key === "receipt") {
    tl.fromTo(q(".lp-anim-receipt"), { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.7, ease: "power2.inOut" }, at)
      .fromTo(q(".lp-anim-line"), { opacity: 0, x: -12 }, { opacity: 1, x: 0, duration: 0.3, stagger: 0.15 }, at + 0.3);
  }
  if (key === "manifest") {
    tl.fromTo(q(".lp-badge-from"), { opacity: 1 }, { opacity: 0, duration: 0.25 }, at + 0.9)
      .fromTo(q(".lp-badge-to"), { opacity: 0 }, { opacity: 1, duration: 0.25 }, at + 0.9);
  }
  counts.forEach((c, i) => tl.add(countTween(c, { duration: 0.8 }), at + 0.2 + i * 0.08));
}

export default function FeatureStory() {
  const wrap = useRef(null);
  const root = useRef(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ, (ctx) => {
        const { desktop, reduce } = ctx.conditions;
        if (reduce) return undefined;

        const weight = wrap.current.querySelector(".lp-scale-weight");
        const total = wrap.current.querySelector(".lp-scale-total");
        if (weight && total) {
          const wt = countTween(weight, { duration: 1.6, paused: true, ease: "power3.out" });
          const tt = countTween(total, { duration: 1.6, paused: true, ease: "power3.out" });
          ScrollTrigger.create({
            trigger: weight,
            start: "top 85%",
            once: true,
            onEnter: () => {
              wt.play();
              tt.play();
            }
          });
        }

        if (desktop) {
          const panels = gsap.utils.toArray(".lp-device .lp-panel");
          const rail = root.current.querySelector(".lp-rail-fill");
          const tl = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: root.current,
              start: "top 55%",
              end: "bottom bottom",
              scrub: 0.5,
              onUpdate: (self) => {
                const i = Math.min(STEPS.length - 1, Math.floor(self.progress * STEPS.length));
                root.current.dataset.active = String(i);
              }
            }
          });
          root.current.dataset.active = "0";
          gsap.set(panels.slice(1), { autoAlpha: 0 });
          tl.fromTo(rail, { scaleY: 0 }, { scaleY: 1, duration: STEPS.length }, 0);
          STEPS.forEach((s, i) => {
            if (i > 0) {
              tl.to(panels[i - 1], { autoAlpha: 0, y: -36, scale: 0.97, duration: 0.25 }, i - 0.05)
                .fromTo(panels[i], { autoAlpha: 0, y: 36, scale: 0.97 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.3 }, i + 0.05);
            }
            animatePreview(tl, panels[i], s.key, i + (i === 0 ? 0 : 0.2));
          });
          return () => {
            delete root.current.dataset.active;
          };
        }

        // Stacked layout: each card plays once as it enters.
        gsap.utils.toArray(".lp-step").forEach((step) => {
          const key = step.dataset.key;
          const preview = step.querySelector(".lp-step-preview");
          const tl = gsap.timeline({
            scrollTrigger: { trigger: step, start: "top 82%", once: true }
          });
          tl.fromTo(step, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" });
          animatePreview(tl, preview, key, 0.2);
        });
        return undefined;
      });
      return () => mm.revert();
    },
    { scope: wrap }
  );

  return (
    <section id="features" className="lp-section lp-story-wrap" ref={wrap}>
      <div className="lp-intro-split">
        <div className="lp-section-intro" data-reveal>
          <span className="lp-eyebrow">Counter-Tested Workflow</span>
          <h2 className="lp-section-heading">Built for the pace of a morning market rush.</h2>
          <p className="lp-section-desc">
            Standard barcode POS systems stall when a customer asks for 0.65 kg of carrots and three
            bundles of greens. ELY.pos handles every counter scenario natively.
          </p>
        </div>
        <div data-reveal>
          <ScaleCard />
        </div>
      </div>

      <div className="lp-story" ref={root} data-active="0">
        <div className="lp-story-sticky">
          <ol className="lp-steps">
            <span className="lp-rail" aria-hidden="true">
              <span className="lp-rail-fill" />
            </span>
            {STEPS.map((s, i) => (
              <li className="lp-step" data-key={s.key} data-i={i} key={s.key}>
                <div className={`lp-bento-icon ${s.tone}`}>
                  <s.Icon size={22} weight="bold" />
                </div>
                <div className="lp-step-text">
                  <h3>{s.title}</h3>
                  <div className="lp-step-collapse">
                    <p className="lp-step-body">{s.body}</p>
                  </div>
                </div>
                <div className="lp-step-preview" aria-hidden="true">
                  <s.Preview />
                </div>
              </li>
            ))}
          </ol>

          <div className="lp-device" aria-hidden="true">
            <div className="lp-device-bar">
              <i /> <i /> <i />
              <span>ELY.pos · Register</span>
            </div>
            <div className="lp-device-screen">
              {STEPS.map((s) => (
                <div className="lp-panel" key={s.key}>
                  <s.Preview />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

