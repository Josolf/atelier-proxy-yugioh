import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  normalize,
  parseDeckText,
  layout,
  cutMarks,
  expandDeck,
  cardFields,
  splitEffects,
  splitFrenchDatabaseText,
  looksEnglish,
  normalizePrintSettings,
  bleedRect,
  printPages,
} from "../src/domain.mjs";
test("Fond perdu : migration et réglages bornés, zéro conservé", () => {
  assert.deepEqual(normalizePrintSettings(), {
    gap: 3,
    bleed: 1,
    bleedStyle: "edge",
    trimHints: true,
    marks: true,
    stripLines: false,
    dpi: 350,
    duplex: false,
    flip: "long",
    backOffsetX: 0,
    backOffsetY: 0,
    mark: "",
  });
  assert.equal(normalizePrintSettings({ bleed: 0 }).bleed, 0);
  assert.equal(normalizePrintSettings({ gap: 2, bleed: 1 }).gap, 3);
  assert.equal(normalizePrintSettings({ gap: 2, bleed: 0.5 }).gap, 2);
  for (const bleed of [-1, 2, NaN, Infinity, "1", null])
    assert.equal(normalizePrintSettings({ bleed }).bleed, 1);
});

test("Haute définition et duplex : migration et validation", () => {
  assert.equal(normalizePrintSettings({ dpi: 1200 }).dpi, 1200);
  for (const dpi of [0, 2400, "1200", Infinity])
    assert.equal(normalizePrintSettings({ dpi }).dpi, 350);
  assert.equal(
    normalizePrintSettings({ duplex: "true", flip: "bad" }).duplex,
    false,
  );
  assert.equal(normalizePrintSettings({ flip: "bad" }).flip, "long");
});

test("Duplex : superposition exacte des formats finis et fonds perdus, même sur feuille incomplète", () => {
  const entries = [{ key: "a", quantity: 10 }];
  for (const bleed of [0, 0.5, 1])
    for (const gap of [2, 3, 4, 5, 6])
      for (const flip of ["long", "short"]) {
        const pages = printPages(entries, { duplex: true, flip, bleed, gap });
        assert.deepEqual(
          pages.map((p) => [p.sheet, p.side, p.items.length]),
          [
            [0, "front", 9],
            [0, "back", 9],
            [1, "front", 1],
            [1, "back", 1],
          ],
        );
        for (const p of [0, 2])
          for (let i = 0; i < pages[p].items.length; i++) {
            const f = pages[p].items[i].rect,
              b = pages[p + 1].items[i].rect;
            assert.equal(f.width, 59);
            assert.equal(b.width, 59);
            assert.equal(f.height, 86);
            assert.equal(b.height, 86);
            assert.equal(flip === "long" ? 210 - b.x - b.width : b.x, f.x);
            assert.equal(flip === "short" ? 297 - b.y - b.height : b.y, f.y);
            const fb = bleedRect(f, bleed),
              bb = bleedRect(b, bleed);
            assert.equal(flip === "long" ? 210 - bb.x - bb.width : bb.x, fb.x);
            assert.equal(
              flip === "short" ? 297 - bb.y - bb.height : bb.y,
              fb.y,
            );
            assert.equal(pages[p + 1].rotation, flip === "short" ? 180 : 0);
          }
      }
  assert.deepEqual(printPages([], { duplex: true }), []);
});
test("Fond perdu : format final inchangé, aucun chevauchement et repères hors encre", () => {
  for (const bleed of [0, 0.5, 1])
    for (const gap of [2, 3, 4, 5, 6]) {
      const settings = normalizePrintSettings({ gap, bleed });
      const positions = layout(settings.gap);
      const bleeds = positions.map((r) => bleedRect(r, bleed));
      for (const [i, r] of positions.entries()) {
        const b = bleeds[i];
        assert.equal(r.width, 59);
        assert.equal(r.height, 86);
        assert.equal(b.width, 59 + 2 * bleed);
        assert.equal(b.height, 86 + 2 * bleed);
        assert.equal(b.x + b.width / 2, r.x + r.width / 2);
        assert.equal(b.y + b.height / 2, r.y + r.height / 2);
        assert.ok(
          b.x >= 9 && b.y >= 9 && b.x + b.width <= 201 && b.y + b.height <= 288,
        );
        for (const other of bleeds.slice(i + 1))
          assert.ok(
            b.x + b.width < other.x ||
              other.x + other.width < b.x ||
              b.y + b.height < other.y ||
              other.y + other.height < b.y,
          );
        for (const [x1, y1, x2, y2] of cutMarks(r, bleed)) {
          assert.ok(
            (x1 === x2 && [r.x, r.x + r.width].includes(x1)) ||
              (y1 === y2 && [r.y, r.y + r.height].includes(y1)),
          );
          for (const area of bleeds)
            assert.ok(
              Math.max(x1, x2) < area.x ||
                Math.min(x1, x2) > area.x + area.width ||
                Math.max(y1, y2) < area.y ||
                Math.min(y1, y2) > area.y + area.height,
            );
        }
      }
    }
});
test("Recherche française sans accents, ponctuation ni casse", () => {
  assert.equal(
    normalize("Floraison de Cendres"),
    normalize("FLORAISON DE CENDRES"),
  );
  assert.equal(normalize("Étoile d’Été"), normalize("etoile d'ete"));
});
test("Liste multi-cartes et quantités explicites", () => {
  assert.deepEqual(
    parseDeckText(
      "2x Floraison de Cendres et Joyeux Printemps / 1x Dragon Blanc aux Yeux Bleus\n3×Raigeki",
    ),
    [
      { name: "Floraison de Cendres et Joyeux Printemps", quantity: 2 },
      { name: "Dragon Blanc aux Yeux Bleus", quantity: 1 },
      { name: "Raigeki", quantity: 3 },
    ],
  );
  assert.throws(() => parseDeckText("0x Raigeki"));
  assert.throws(() => parseDeckText("100x Raigeki"));
});
test("A4 : neuf cartes à taille réelle, espacements, marges et repères hors cartes", () => {
  for (const gap of [2, 3, 4, 5, 6]) {
    const positions = layout(gap);
    assert.equal(positions.length, 9);
    for (const r of positions) {
      assert.equal(r.width, 59);
      assert.equal(r.height, 86);
      assert.ok(r.x >= 10 && r.y >= 10);
      assert.ok(r.x + r.width <= 200 && r.y + r.height <= 287);
      for (const line of cutMarks(r)) {
        for (let i = 0; i < 4; i += 2)
          assert.ok(
            line[i] <= r.x ||
              line[i] >= r.x + r.width ||
              line[i + 1] <= r.y ||
              line[i + 1] >= r.y + r.height,
          );
      }
    }
    assert.equal(positions[1].x - positions[0].x - 59, gap);
    assert.equal(positions[3].y - positions[0].y - 86, gap);
  }
  assert.throws(() => layout(20));
});
test("Pagination préserve les exemplaires et bloque les quantités invalides", () => {
  assert.equal(expandDeck([{ quantity: 9 }, { quantity: 1 }]).length, 10);
  for (const quantity of [0, -1, 1.5, 100, NaN])
    assert.throws(() => expandDeck([{ quantity }]));
  assert.throws(() => expandDeck([{ quantity: 99 }, { quantity: 99 }]));
});
const monster = {
  id: 1,
  name: "Exemple",
  desc: "Texte français.",
  frameType: "effect",
  type: "Effect Monster",
  race: "Dragon",
  attribute: "LIGHT",
  atk: 0,
  def: 0,
  level: 3,
  typeline: ["Dragon", "Effect"],
};
test("Lien : aucun niveau et aucune DEF, toutes les flèches au bon emplacement", () => {
  const result = cardFields({
    ...monster,
    frameType: "link",
    linkval: 3,
    linkmarkers: ["Left", "Right", "Bottom"],
  });
  assert.equal(result.star, 0);
  assert.equal(result.def, "");
  assert.equal(result.linkRating, "3");
  assert.deepEqual(result.linkMap, ["4", "6", "8"]);
  assert.throws(() =>
    cardFields({
      ...monster,
      frameType: "link",
      linkval: 3,
      linkmarkers: ["Left"],
    }),
  );
});
test("Monstre Normal sans mot Normal imprimé ; zéro conservé et stats inconnues = ?", () => {
  assert.deepEqual(
    cardFields({
      ...monster,
      frameType: "normal",
      typeline: ["Dragon", "Normal"],
    }).typeAbility,
    ["Dragon"],
  );
  assert.equal(cardFields(monster).atk, "0");
  assert.equal(cardFields({ ...monster, atk: -1 }).atk, "?");
});
test("Magie : symbole français, sous-type et absence de statistiques", () => {
  const r = cardFields({
    ...monster,
    frameType: "spell",
    race: "Quick-Play",
    level: null,
  });
  assert.equal(r.attribute, "SPELL");
  assert.deepEqual(r.typeAbility, ["Carte Magie"]);
  assert.equal(r.subFamily, "QUICK-PLAY");
  assert.equal(r.atk, "");
});
test("Pendule : sections indépendantes et blocage des textes anglais", () => {
  assert.deepEqual(
    splitFrenchDatabaseText(
      "[ Monstre à Effet ]\nEffet monstre.\n----------\n[ Monstre Pendule à Effet ]\nEffet pendule.",
    ),
    { monster_desc: "Effet monstre.", pend_desc: "Effet pendule." },
  );
  assert.equal(
    splitEffects({
      ...monster,
      frameType: "effect_pendulum",
      desc: "[ Pendulum Effect ]\nTexte Pendule\n[ Monster Effect ]\nTexte Monstre",
    }).effect,
    "Texte Monstre",
  );
  assert.throws(() =>
    cardFields({
      ...monster,
      frameType: "effect_pendulum",
      scale: 4,
      monster_desc: "Texte français",
      pend_desc: "You can target 1 monster.",
    }),
  );
  assert.throws(() =>
    cardFields({
      ...monster,
      frameType: "effect_pendulum",
      scale: 4,
      desc: "Texte sans séparation.",
    }),
  );
});
test("Source réelle : Dragon Pendule aux Yeux Impairs intégralement français", async () => {
  const data = JSON.parse(await readFile("data/pendulum-fr.json", "utf8"));
  const t = data.cards["16178681"];
  assert.ok(t.pend_desc.includes("Vous pouvez réduire à 0"));
  assert.ok(t.monster_desc.includes("dommages de combat"));
  for (const c of Object.values(data.cards)) {
    assert.equal(looksEnglish(c.pend_desc), false);
    assert.equal(looksEnglish(c.monster_desc), false);
  }
});
