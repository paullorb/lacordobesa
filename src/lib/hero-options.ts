/** The Córdoba hero options on trial (see components/hero-atlas.tsx). Each has a share link,
 *  /vorschau/<id>, whose link preview shows that option, so the owners see the variation in the
 *  chat before they open it. Delete with hero-atlas once they have chosen. */
export const HERO_OPTIONS = [
  { id: "mapa", n: 1, title: "Mapa", line: "Córdoba en color, detrás de toda la página." },
  { id: "noche", n: 2, title: "Noche", line: "La provincia en oro sobre azul noche, camino a Frankfurt." },
  { id: "postal", n: 3, title: "Postal", line: "Una postal celeste con el matasellos de Alta Gracia." },
] as const;

export type HeroOptionId = (typeof HERO_OPTIONS)[number]["id"];
