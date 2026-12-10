import React, { useRef } from "react";
import { useReveal } from "./motion";
import Header from "./Header";
import Hero from "./Hero";
import Highlights from "./Highlights";
import FeatureScroll from "./FeatureScroll";
import Bento from "./Bento";
import ClosingCta from "./ClosingCta";
import Footer from "./Footer";
import "./landing.css";

export default function LandingPage({ onOpenAuth, onLaunchDemo }) {
  const root = useRef(null);
  useReveal(root);

  const launch = (options) => () => {
    if (typeof onLaunchDemo === "function") onLaunchDemo(options);
  };
  const openAuth = () => {
    if (typeof onOpenAuth === "function") onOpenAuth();
  };

  const demo = launch({ withTour: false, view: "pos" });
  const tour = launch({ withTour: true, view: "pos" });
  const analytics = launch({ withTour: false, view: "dashboard" });

  return (
    <div className="lp" ref={root}>
      <Header onAuth={openAuth} onDemo={demo} onTour={tour} />
      <main>
        <Hero onDemo={demo} onAuth={openAuth} />
        <Highlights />
        <FeatureScroll />
        <Bento onTour={tour} onAnalytics={analytics} />
        <ClosingCta onDemo={demo} onAuth={openAuth} />
      </main>
      <Footer onAuth={openAuth} onTour={tour} />
    </div>
  );
}
