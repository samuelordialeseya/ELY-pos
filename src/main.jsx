import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";
import { AuthProvider } from "./context/AuthContext";

// iPad Safari ignores user-scalable=no in a browser tab, so block its pinch
// gestures directly. Keeps the register at a fixed size for the cashier.
const blockZoom = (event) => event.preventDefault();
["gesturestart", "gesturechange", "gestureend"].forEach((type) =>
  document.addEventListener(type, blockZoom, { passive: false })
);
document.addEventListener("touchmove", (event) => {
  if (event.scale !== undefined && event.scale !== 1) event.preventDefault();
}, { passive: false });


// Focus rings only while a hardware keyboard is driving (see App.css,
// html.kbd-nav). Any tap or click hides them again.
const root = document.documentElement;
window.addEventListener("keydown", (event) => {
  if (event.key === "Tab" || event.key.startsWith("Arrow")) root.classList.add("kbd-nav");
}, true);
window.addEventListener("pointerdown", () => root.classList.remove("kbd-nav"), true);

// Lite motion for older iPads (Safari 16 and older, i.e. iPadOS 16 and older):
// decorative animations are skipped so taps and scrolling stay smooth (see
// App.css, data-lite-motion). Override on any device with ?motion=lite or
// ?motion=full in the address; the choice is remembered on this device.
const motionParam = new URLSearchParams(window.location.search).get("motion");
if (motionParam === "lite" || motionParam === "full") localStorage.setItem("elypos_motion", motionParam);
const motionChoice = localStorage.getItem("elypos_motion");
const ua = navigator.userAgent;
const isIPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const safariMajor = Number((ua.match(/Version\/(\d+)/) || [])[1] || 0);
const isOlderIPad = isIPad && safariMajor > 0 && safariMajor < 17;
if (motionChoice === "lite" || (motionChoice !== "full" && isOlderIPad)) root.dataset.liteMotion = "on";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </React.StrictMode>
);

