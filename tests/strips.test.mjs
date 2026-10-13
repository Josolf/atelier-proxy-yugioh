import test from "node:test";
import assert from "node:assert/strict";
import { printPages, stripCutLines, bleedRect } from "../src/domain.mjs";

test("Massicot : bandes hors fond perdu, feuilles incomplètes et alignement duplex", () => {
  for (const bleed of [0, 0.5, 1]) for (const gap of [2, 3, 4, 5, 6])
    for (const flip of ["long", "short"]) {
      const settings = { bleed, gap, flip, duplex: true, stripLines: true };
      const pages = printPages([{ key: "a", quantity: 10 }], settings);
      for (const [index, page] of pages.entries()) {
        const lines = stripCutLines(page, settings);
        assert.equal(lines.length, index < 2 ? 4 : 2);
        for (const [x1, y1, x2, y2] of lines) {
          assert.equal(x1, 5); assert.equal(x2, 205); assert.equal(y1, y2);
          for (const { rect } of page.items) {
            const b = bleedRect(rect, bleed);
            assert.ok(y1 + 0.075 < b.y || y1 - 0.075 > b.y + b.height);
          }
        }
        if (index % 2) {
          const reflected = lines.map(l => flip === "short" ? 297 - l[1] : l[1]).sort((a,b) => a-b);
          assert.deepEqual(reflected, stripCutLines(pages[index - 1], settings).map(l => l[1]));
        }
        assert.deepEqual(stripCutLines(page, { ...settings, stripLines: false }), []);
      }
    }
});
