"use client";

import { useEffect, useRef } from "react";
import { CORDOBA_OUTLINE } from "@/components/cordoba-outline";
import { CLASSIC_HERO, isHeroOption } from "@/lib/hero-options";

const PARAM = "hero";
const KEY = "lc-hero";

/** Alta Gracia in the 1000 x 1500 frame every Córdoba asset shares. */
const AG = { x: 359.4, y: 674.3 };

/**
 * The drawn layer of the hero designs (see src/app/hero/). Every design shares this markup and
 * shows only its own parts, so swapping designs is CSS alone.
 *
 * The server renders `data-hero={DEFAULT_HERO}` on the element marked `data-hero-host` (.site on
 * the home page), so the default design is in the first paint. `/?hero=mapa|noche|postal` switches
 * to another design for that tab (kept in sessionStorage), `/?hero=clasica` shows the hero from
 * before the designs, and any other value goes back to the default.
 *
 *  - mapa: the map in colour as a fixed layer behind the whole page, a light hero over it.
 *  - noche: the province drawn in a gold line on night blue, with the way from Alta Gracia to
 *    Frankfurt leaving the frame.
 *  - postal: a celeste silhouette on paper, a turning postmark on Alta Gracia.
 */
export function HeroAtlas() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current?.closest<HTMLElement>("[data-hero-host]");
    if (!host) return;
    const initial = host.dataset.hero;
    const param = new URLSearchParams(window.location.search).get(PARAM);
    let option: string | null = param;
    try {
      if (param !== null) {
        if (isHeroOption(param) || param === CLASSIC_HERO) sessionStorage.setItem(KEY, param);
        else sessionStorage.removeItem(KEY);
      }
      option = sessionStorage.getItem(KEY);
    } catch {
      // No sessionStorage (private mode): the URL alone decides.
    }
    if (option === CLASSIC_HERO) delete host.dataset.hero;
    else if (isHeroOption(option)) host.dataset.hero = option;
    return () => {
      if (initial === undefined) delete host.dataset.hero;
      else host.dataset.hero = initial;
    };
  }, []);

  return (
    <div ref={ref} className="hero-atlas" aria-hidden="true">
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
