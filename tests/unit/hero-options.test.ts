/** The hero options' share links (/vorschau/<id>) only work if every option has its card in
 *  public/assets/og and the switch in hero-atlas.tsx knows the same ids. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { HERO_OPTIONS } from "@/lib/hero-options";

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

test("the hero switch accepts exactly the shared options", () => {
  const atlas = readFileSync(path.join(process.cwd(), "src", "components", "hero-atlas.tsx"), "utf8");
  const ids = JSON.parse(atlas.match(/const OPTIONS = (\[[^\]]*\])/)![1]);
  assert.deepEqual(ids, HERO_OPTIONS.map((o) => o.id));
});
