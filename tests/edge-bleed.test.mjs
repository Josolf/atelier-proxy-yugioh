import test from "node:test";
import assert from "node:assert/strict";
import {
  edgeBleedPatches,
  trimCornerHints,
  normalizePrintSettings,
} from "../src/domain.mjs";

test("Prolongement : recouvrement anti-liseré borné, tous les fonds perdus et rotations", () => {
  const r = { x: 11.5, y: 16.5, width: 59, height: 86 };
  assert.equal(normalizePrintSettings().bleedStyle, "edge");
  assert.equal(normalizePrintSettings().trimHints, true);
  assert.equal(normalizePrintSettings({ trimHints: false }).trimHints, false);
  for (const b of [0, 0.5, 1])
    for (const angle of [0, 180]) {
      const patches = edgeBleedPatches(r, b, angle);
      assert.equal(patches.length, b ? 8 : 0);
      let area = 0;
      for (const { rect: d, source: s } of patches) {
        assert.ok(
          d.x + d.width <= r.x + 0.041 ||
            d.x >= r.x + r.width - 0.041 ||
            d.y + d.height <= r.y + 0.041 ||
            d.y >= r.y + r.height - 0.041,
        );
        assert.ok(
          s.x >= 0 &&
            s.y >= 0 &&
            s.x + s.width <= 1.0000001 &&
            s.y + s.height <= 1.0000001,
        );
        area += d.width * d.height;
        assert.ok(d.x >= r.x - b - 1e-8 && d.y >= r.y - b - 1e-8);
        assert.ok(
          d.x + d.width <= r.x + 59 + b + 1e-8 &&
            d.y + d.height <= r.y + 86 + b + 1e-8,
        );
      }
      assert.ok(area >= (59 + 2 * b) * (86 + 2 * b) - 59 * 86);
    }
  const hints = trimCornerHints(r);
  assert.equal(hints.length, 8);
  for (const [x, y, x2, y2] of hints) {
    assert.ok(x === r.x || x === r.x + 59);
    assert.ok(y === r.y || y === r.y + 86);
    assert.ok(Math.abs(Math.hypot(x2 - x, y2 - y) - 0.7) < 1e-8);
  }
});
