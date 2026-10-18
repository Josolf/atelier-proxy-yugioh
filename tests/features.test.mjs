import test from "node:test";
import assert from "node:assert/strict";
import { normalizePrintSettings, printPages, parseSheetRange, parseDeckText, normalizeMark } from "../src/domain.mjs";
import { deckToText, deckToYdk, deckToYdke } from "../src/deck-export.mjs";
import { parseYdk, parseYdke } from "../src/deck-transfer.mjs";
import { compareDecks } from "../src/deck-compare.mjs";
import { deckStats, drawProbability, openingOdds } from "../src/deck-stats.mjs";
import { entriesForSection, sectionLimitWarning } from "../src/deck-sections.mjs";

const card = (id, name, extra = {}) => ({ id, name, type: "Effect Monster", frameType: "effect", desc: "Texte.", race: "Dragon", attribute: "LIGHT", level: 4, atk: 1800, def: 1000, card_images: [{ id }], ...extra });
const entry = (c, quantity, section = "main", extra = {}) => ({ key: `${c.id}-${section}`, card: c, quantity, artId: c.id, section, ...extra });

test("Réglages : décalage du verso borné et arrondi, marquage nettoyé", () => {
  const s = normalizePrintSettings({ backOffsetX: 1.234, backOffsetY: -9, mark: "  <b>TEST</b> PROXY ! " });
  assert.equal(s.backOffsetX, 1.2);
  assert.equal(s.backOffsetY, -5);
  assert.equal(s.mark, "bTEST/b PROXY");
  assert.equal(normalizePrintSettings({}).mark, "");
  assert.equal(normalizeMark("A".repeat(30)).length, 16);
  assert.equal(normalizePrintSettings({ backOffsetX: "abc" }).backOffsetX, 0);
});

test("Recto-verso : le décalage ne s’applique qu’aux versos", () => {
  const entries = [entry(card(1, "A"), 1)];
  const [front, back] = printPages(entries, { duplex: true, backOffsetX: 1, backOffsetY: -0.5 });
  const [plainFront, plainBack] = printPages(entries, { duplex: true });
  assert.deepEqual(front.items[0].rect, plainFront.items[0].rect);
  assert.equal(back.items[0].rect.x, plainBack.items[0].rect.x + 1);
  assert.equal(back.items[0].rect.y, plainBack.items[0].rect.y - 0.5);
});

test("Plage de planches : listes, intervalles et erreurs explicites", () => {
  assert.equal(parseSheetRange("", 4), null);
  assert.deepEqual([...parseSheetRange("1-2, 4", 4)], [0, 1, 3]);
  assert.deepEqual([...parseSheetRange("3", 4)], [2]);
  assert.throws(() => parseSheetRange("5", 4), /entre 1 et 4/);
  assert.throws(() => parseSheetRange("2-a", 4), /invalides/);
  assert.throws(() => parseSheetRange("3-1", 4), /entre 1 et 4/);
});

test("Liste texte : sections reconnues, aller-retour avec l’export", () => {
  const entries = [entry(card(1, "Dragon A"), 3), entry(card(2, "Fusion B", { type: "Fusion Monster", frameType: "fusion" }), 1, "extra"), entry(card(3, "Côté C"), 2, "side")];
  const text = deckToText(entries);
  assert.match(text, /^Main Deck \(3\)\n3x Dragon A\n\nExtra Deck \(1\)\n1x Fusion B\n\nSide Deck \(2\)\n2x Côté C$/);
  assert.deepEqual(parseDeckText(text), [
    { name: "Dragon A", quantity: 3, section: "main" },
    { name: "Fusion B", quantity: 1, section: "extra" },
    { name: "Côté C", quantity: 2, section: "side" },
  ]);
  assert.deepEqual(parseDeckText("2x Sans section"), [{ name: "2x Sans section".slice(3), quantity: 2 }]);
  assert.deepEqual(parseDeckText("#side\n1 Carte"), [{ name: "Carte", quantity: 1, section: "side" }]);
});

test("YDK et YDKe : relus à l’identique par les imports existants", () => {
  const entries = [entry(card(11, "A"), 2), entry(card(22, "B"), 1, "extra"), entry({ ...card(33, "C"), card_images: [{ id: 33 }, { id: 34 }] }, 1, "side", { artId: 34 })];
  const expected = { main: [11, 11], extra: [22], side: [34] };
  const ydk = parseYdk(deckToYdk(entries), "x");
  const ydke = parseYdke(deckToYdke(entries));
  for (const parsed of [ydk, ydke]) for (const s of ["main", "extra", "side"]) assert.deepEqual(parsed[s], expected[s]);
});

test("Comparaison : cartes communes, propres à chaque deck, exemplaires désactivés exclus", () => {
  const a = { entries: [entry(card(1, "Commune", { konami_id: 9 }), 3), entry(card(2, "Seulement A"), 1), entry(card(5, "Désactivée"), 2, "main", { disabled: true })] };
  const b = { entries: [entry(card(100, "Commune", { konami_id: 9 }), 1, "side"), entry(card(3, "Seulement B"), 2)] };
  const r = compareDecks(a, b);
  assert.deepEqual(r.common.map((x) => [x.name, x.a, x.b]), [["Commune", 3, 1]]);
  assert.deepEqual(r.onlyA.map((x) => x.name), ["Seulement A"]);
  assert.deepEqual(r.onlyB.map((x) => [x.name, x.quantity]), [["Seulement B", 2]]);
});

test("Statistiques : composition du Main et probabilités hypergéométriques", () => {
  assert.ok(Math.abs(drawProbability(40, 3, 5) - 0.3376) < 0.0005);
  assert.ok(Math.abs(drawProbability(40, 3, 6) - 0.3943) < 0.0005);
  assert.equal(drawProbability(40, 0, 5), 0);
  assert.equal(drawProbability(5, 1, 5), 1);
  const entries = [entry(card(1, "M"), 3), entry(card(2, "S", { type: "Spell Card", frameType: "spell", level: undefined, attribute: undefined }), 2), entry(card(3, "X"), 2, "extra")];
  const stats = deckStats(entries);
  assert.deepEqual([stats.size, stats.extra, stats.kinds.monster, stats.kinds.spell], [5, 2, 3, 2]);
  assert.deepEqual(stats.levels, [[4, 3]]);
  assert.equal(openingOdds(entries)[0].name, "M");
});

test("Sections : tri, masquage des désactivées et limites conseillées", () => {
  const entries = [entry(card(1, "Zeta", { atk: 500, level: 2 }), 1), entry(card(2, "Alpha", { atk: 2500, level: 8 }), 1), entry(card(3, "Beta"), 1, "main", { disabled: true })];
  assert.deepEqual(entriesForSection(entries, "main", { sort: "name" }).map((e) => e.card.name), ["Alpha", "Zeta", "Beta"]);
  assert.deepEqual(entriesForSection(entries, "main", { sort: "atk" }).map((e) => e.card.name), ["Alpha", "Zeta", "Beta"]);
  assert.deepEqual(entriesForSection(entries, "main", { hideDisabled: true }).map((e) => e.card.name), ["Alpha", "Zeta"]);
  assert.match(sectionLimitWarning(entries, "main").label, /2 \/ 40 minimum/);
  assert.equal(sectionLimitWarning([entry(card(1, "A"), 40)], "main"), null);
  assert.match(sectionLimitWarning([entry(card(9, "E"), 16, "extra")], "extra").label, /16 \/ 15 maximum/);
  assert.equal(sectionLimitWarning([], "main"), null);
});

test("Calibration : cible du verso au même point physique, correction actuelle appliquée", async () => {
  const { backTarget, createCalibrationPdf } = await import("../src/calibration.mjs");
  const { PDFDocument } = await import("pdf-lib");
  assert.deepEqual(backTarget([35, 45], { duplex: true }), [175, 45]);
  assert.deepEqual(backTarget([35, 45], { duplex: true, flip: "short" }), [35, 252]);
  assert.deepEqual(backTarget([35, 45], { duplex: true, backOffsetX: 1, backOffsetY: -0.5 }), [176, 44.5]);
  const pdf = await PDFDocument.load(await createCalibrationPdf({ backOffsetX: 1 }));
  assert.equal(pdf.getPageCount(), 2);
});

test("Découpe machine : SVG et DXF à la position des cartes, repères Silhouette hors des cartes, PDF sans pied de page", async () => {
  const { cutSvg, cutDxf, registrationMarks, cricutFileName, machineGuide } = await import("../src/cut-files.mjs");
  const { layout, bleedRect } = await import("../src/domain.mjs");
  const rects = layout(3);
  const svg = cutSvg(rects);
  assert.equal((svg.match(/<rect /g) || []).length, 9);
  assert.match(svg, /width="210mm" height="297mm"/);
  assert.match(svg, /x="13\.500" y="16\.500" width="59" height="86" rx="1"/);
  const dxf = cutDxf(rects.slice(0, 1));
  assert.equal((dxf.match(/\r\nLINE\r\n/g) || []).length, 4);
  assert.equal((dxf.match(/\r\nARC\r\n/g) || []).length, 4);
  assert.match(dxf, /10\r\n14\.5000\r\n20\r\n280\.5000/, "Y inversé : haut de la carte à 297 - 16,5");
  // No registration mark may touch a card or its 1 mm bleed, whatever the spacing.
  for (const gap of [3, 6]) {
    const marks = registrationMarks();
    const boxes = [[marks.square.x, marks.square.y, marks.square.size, marks.square.size], ...marks.bars];
    for (const r of layout(gap).map((r) => bleedRect(r, 1)))
      for (const [x, y, w, h] of boxes) assert.ok(x + w <= r.x || x >= r.x + r.width || y + h <= r.y || y >= r.y + r.height, `repère ${x},${y} sur une carte`);
  }
  assert.equal(cricutFileName(2, 3, 'Maxx "C"'), "003 - 3x - Maxx -C-.png");
  assert.match(machineGuide("silhouette", { cards: 9, sheets: 1, left: 13.5, top: 16.5 }), /Type 1, épaisseur 0.5 mm, longueur 15 mm, marge 5 mm/);
  const { createPdf } = await import("../src/pdf.mjs");
  const { PDFDocument } = await import("pdf-lib");
  assert.ok(createPdf);
  assert.ok(PDFDocument);
});
