/** The hero options' share links (/vorschau/<id>) only work if every option has its card in
 *  public/assets/og, and every design only works if its stylesheet is imported. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { DEFAULT_HERO, HERO_OPTIONS, isHeroOption } from "@/lib/hero-options";

test("every hero option has a 1200 x 630 JPEG card", () => {
  for (const o of HERO_OPTIONS) {
    const file = path.join(process.cwd(), "public", "assets", "og", `hero-${o.id}.jpg`);
    assert.ok(existsSync(file), `missing ${file}`);
    const buf = readFileSync(file);
    // Walk the JPEG segments to the first start-of-frame, which holds the size.
    let i = 2;
    while (i < buf.length && !(buf[i + 1] >= 0xc0 && buf[i + 1] <= 0xc3)) i += 2 + buf.readUInt16BE(i + 2);
    assert.deepEqual({ height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) }, { height: 630, width: 1200 }, o.id);
  }
});

test("every hero design has its stylesheet, imported in globals.css", () => {
  const globals = readFileSync(path.join(process.cwd(), "src", "app", "globals.css"), "utf8");
  for (const o of HERO_OPTIONS) {
    const css = readFileSync(path.join(process.cwd(), "src", "app", "hero", `${o.id}.css`), "utf8");
    assert.ok(globals.includes(`@import "./hero/${o.id}.css";`), `globals.css does not import hero/${o.id}.css`);
    // A design only styles under its own attribute, so the others never leak into it.
    const outside = css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*\s*\}/g, "")
      .match(/(?:^|})\s*([^@{}][^{}]*)\{/g)
      ?.map((m) => m.replace(/^}?\s*/, "").replace(/\{$/, "").trim())
      .filter((sel) => !sel.startsWith("@"))
      .filter((sel) => sel.split(",").some((part) => !part.includes(`[data-hero="${o.id}"]`)));
    assert.deepEqual(outside ?? [], [], `${o.id}.css styles outside [data-hero="${o.id}"]`);
  }
});

test("the default design is one of the options", () => {
  assert.ok(isHeroOption(DEFAULT_HERO));
});
