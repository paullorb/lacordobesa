"use client";

import { useEffect } from "react";
import { CORDOBA_OUTLINE } from "@/components/cordoba-outline";

const PARAM = "hero";
const KEY = "lc-hero";
const OPTIONS = ["mapa", "noche", "postal"] as const;
type HeroOption = (typeof OPTIONS)[number];

/** Alta Gracia in the 1000 x 1500 frame every Córdoba asset shares. */
const AG = { x: 359.4, y: 674.3 };

/**
 * Trial: three hero designs built round the map of Córdoba, for the owners to choose from.
 *
 * Production keeps today's hero. `/?hero=mapa`, `/?hero=noche` or `/?hero=postal` turns an option
 * on for that tab (kept in sessionStorage); `/?hero=aus` turns it off again. Every rule that draws
 * an option matches only `html[data-hero="…"]`, so without the flag none of their maps is
 * requested. Delete this component, cordoba-outline.ts and the "hero options" CSS block once the
 * owners have chosen, and fold the chosen option into the hero for good.
 *
 *  - mapa: the map in colour as a fixed layer behind the whole page, a light hero over it.
 *  - noche: the province drawn in a gold line on night blue, with the way from Alta Gracia to
 *    Frankfurt leaving the frame.
 *  - postal: a celeste silhouette on paper, a turning postmark on Alta Gracia.
 */
export function HeroAtlas() {
  useEffect(() => {
    const root = document.documentElement;
    let option: string | null = null;
    try {
      const param = new URLSearchParams(window.location.search).get(PARAM);
      if (param !== null) {
        if (OPTIONS.includes(param as HeroOption)) sessionStorage.setItem(KEY, param);
        else sessionStorage.removeItem(KEY);
      }
      option = sessionStorage.getItem(KEY);
    } catch {
      option = new URLSearchParams(window.location.search).get(PARAM);
    }
    if (option && OPTIONS.includes(option as HeroOption)) root.dataset.hero = option;
    return () => {
      delete root.dataset.hero;
    };
  }, []);

  return (
    <div className="hero-atlas" aria-hidden="true">
      <div className="hero-atlas-frame">
        <svg className="hero-atlas-draw" viewBox="0 0 1000 1500" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          {/* noche: the outline draws itself, then the way to Frankfurt leaves the frame. */}
          <path className="atlas-outline" d={CORDOBA_OUTLINE} pathLength={1} />
          <path
            className="atlas-route"
            d={`M${AG.x} ${AG.y} C ${AG.x + 260} ${AG.y - 120} ${AG.x + 520} ${AG.y - 520} ${AG.x + 900} ${AG.y - 980}`}
            pathLength={1}
          />
          {/* postal: a postmark turning round Alta Gracia. */}
          <g className="atlas-stamp" transform={`translate(${AG.x} ${AG.y})`}>
            <defs>
              <path id="atlas-stamp-ring" d="M0 -92 A92 92 0 1 1 -0.1 -92" />
            </defs>
            <circle r="118" className="atlas-stamp-disc" />
            <circle r="110" className="atlas-stamp-edge" />
            <g className="atlas-stamp-turn">
              <circle r="104" fill="none" />
              <text>
                <textPath href="#atlas-stamp-ring">ALTA GRACIA · CÓRDOBA · ARGENTINA · </textPath>
              </text>
            </g>
          </g>
          <g className="atlas-pin" transform={`translate(${AG.x} ${AG.y})`}>
            <circle className="atlas-pin-ring" r="16" />
            <circle className="atlas-pin-ring b" r="16" />
            <circle className="atlas-pin-dot" r="9" />
          </g>
        </svg>
      </div>
      <p className="hero-atlas-coords">
        <span>31°39′ S · 64°26′ W</span>
        <span className="hero-atlas-dest">Alta Gracia · Frankfurt · 11.580 km</span>
      </p>
    </div>
  );
}

/** mapa: the province in colour behind the whole page. Outside the hero on purpose: the hero's
 *  scroll-driven motion makes it the containing block of anything fixed inside it. */
export function HeroFondo() {
  return <div className="hero-fondo" aria-hidden="true" />;
}
