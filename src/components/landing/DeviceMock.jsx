import React from "react";

/*
 * A drawn (HTML) picture of the register on an iPad. Decoration only: aria-hidden.
 * Everything inside is sized in `em`, so the whole screen scales from one font-size.
 */

const PRODUCTS = [
  { name: "Sibuyas Pula", sub: "Red Onion", price: "140.00", unit: "kg", tone: "root", active: true },
  { name: "Sweet Mango", sub: "Cebu", price: "160.00", unit: "kg", tone: "fruit" },
  { name: "Kangkong", sub: "Water Spinach", price: "25.00", unit: "tali", tone: "veg" },
  { name: "Avocado", sub: "Davao", price: "150.00", unit: "kg", tone: "fruit" },
  { name: "Baguio Beans", sub: "Fresh", price: "180.00", unit: "kg", tone: "veg" },
  { name: "Banana Lakatan", sub: "Per kilo", price: "90.00", unit: "kg", tone: "fruit" },
  { name: "Calamansi", sub: "Per kilo", price: "80.00", unit: "kg", tone: "fruit" },
  { name: "Fuji Apple", sub: "Large", price: "35.00", unit: "pc", tone: "fruit" },
  { name: "Bawang", sub: "Garlic", price: "170.00", unit: "kg", tone: "root" },
  { name: "Kamatis", sub: "Tomatoes", price: "90.00", unit: "kg", tone: "veg" },
  { name: "Papaya Solo", sub: "Per kilo", price: "70.00", unit: "kg", tone: "fruit" },
  { name: "Pechay Baguio", sub: "Per kilo", price: "75.00", unit: "kg", tone: "veg" }
];

const CART = [
  { name: "Sibuyas Pula (Red Onion)", calc: "0.65 kg × ₱140.00", total: "₱91.00" },
  { name: "Kangkong", calc: "3 tali × ₱25.00", total: "₱75.00" },
  { name: "Sweet Mango (Cebu)", calc: "1.20 kg × ₱160.00", total: "₱192.00" }
];

export function DeviceFrame({ children, className = "" }) {
  return (
    <div className={`lp-device ${className}`} aria-hidden="true">
      <div className="lp-device-screen">{children}</div>
    </div>
  );
}

export default function RegisterMock() {
  return (
    <div className="m-register">
      <div className="m-rail">
        <img src="/landing-logo.png" alt="" />
        <i className="is-on" />
        <i />
        <i />
        <i />
        <i />
      </div>

      <div className="m-catalog">
        <div className="m-top">
          <div>
            <b>Register</b>
            <span>Wednesday · 8:42 AM</span>
          </div>
          <div className="m-search">Search produce</div>
        </div>
        <div className="m-chips">
          <span className="is-on">All</span>
          <span>Fruits</span>
          <span>Vegetables</span>
          <span>Root crops</span>
        </div>
        <div className="m-grid">
          {PRODUCTS.map((p) => (
            <div className={`m-card${p.active ? " is-on" : ""}`} key={p.name}>
              <span className={`m-dot ${p.tone}`} />
              <b>{p.name}</b>
              <small>{p.sub}</small>
              <em>
                ₱{p.price}
                <span> / {p.unit}</span>
              </em>
            </div>
          ))}
        </div>
      </div>

      <div className="m-cart">
        <div className="m-cart-head">
          <b>Current sale</b>
          <span>Walk-in customer</span>
        </div>
        <div className="m-lines">
          {CART.map((l) => (
            <div className="m-line" key={l.name}>
              <div>
                <b>{l.name}</b>
                <small>{l.calc}</small>
              </div>
              <span>{l.total}</span>
            </div>
          ))}
        </div>
        <div className="m-sum">
          <div>
            <span>Subtotal</span>
            <span>₱358.00</span>
          </div>
          <div className="m-total">
            <span>Total</span>
            <b>₱358.00</b>
          </div>
          <div className="m-pay">
            <span className="is-on">Cash</span>
            <span>GCash</span>
          </div>
          <div className="m-complete">Complete sale</div>
        </div>
      </div>
    </div>
  );
}
