/** The home hero's designs. Each one is a CSS file in src/app/hero/<id>.css that matches only
 *  `[data-hero="<id>"]`, plus a share link, /vorschau/<id>, whose link preview shows that design,
 *  so the owners see a variation in the chat before they open it. */
export const HERO_OPTIONS = [
  { id: "mapa", n: 1, title: "Mapa", line: "Córdoba en color, detrás de toda la página." },
  { id: "noche", n: 2, title: "Noche", line: "La provincia en oro sobre azul noche, camino a Frankfurt." },
  { id: "postal", n: 3, title: "Postal", line: "Una postal celeste con el matasellos de Alta Gracia." },
] as const;

export type HeroOptionId = (typeof HERO_OPTIONS)[number]["id"];

/** The design the home page ships with. Swapping the live design is this one line. "noche" was the
 *  owners' pick on 2026-12-10, on trial: expect it to change with their feedback. */
export const DEFAULT_HERO: HeroOptionId = "noche";

/** `?hero=clasica` shows the hero as it was before the designs: the colour map with the WebGL
 *  light, no data-hero attribute at all. */
export const CLASSIC_HERO = "clasica";

export function isHeroOption(value: string | null | undefined): value is HeroOptionId {
  return HERO_OPTIONS.some((o) => o.id === value);
}
