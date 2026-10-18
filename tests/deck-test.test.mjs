import test from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/app/test/engine.ts";

const card = (uid, extra = {}) => ({ uid, name: uid, entryKey: null, frame: "effect", race: "Dragon", level: 4, atk: 1800, def: 1000, pendulum: false, extra: false, token: false, ...extra });
const fixed = () => 0.5;
function game(list, first = true) {
  return E.newGame(list, first, fixed);
}
const main = Array.from({ length: 10 }, (_, i) => card("m" + i));

test("Partie : main de 5, Extra Deck à part, pas de pioche au premier tour du joueur qui commence", () => {
  const s = game([...main, card("x1", { frame: "xyz", extra: true })]);
  assert.equal(s.hand.length, 5);
  assert.equal(s.deck.length, 5);
  assert.deepEqual(s.extra, [{ uid: "x1", faceUp: false }]);
  assert.equal(s.turn, 1);
  const t2 = E.nextTurn(s);
  assert.deepEqual([t2.turn, t2.hand.length, t2.phase, t2.normalSummon], [2, 6, "main1", false]);
  const empty = E.nextTurn({ ...s, deck: [] });
  assert.match(empty.log.at(-1), /Deck est vide/);
});

test("Règles automatiques : Pendule vers l’Extra Deck face recto, monstre d’Extra Deck jamais en main, matériels Xyz, Jeton", () => {
  let s = game([...main, card("p", { pendulum: true }), card("x", { frame: "xyz", extra: true }), card("f", { frame: "fusion", extra: true })]);
  s = E.move(s, "p", { zone: "mmz", index: 0 });
  s = E.move(s, "p", { zone: "gy" });
  assert.deepEqual(s.extra.find((c) => c.uid === "p"), { uid: "p", faceUp: true });
  assert.equal(s.gy.includes("p"), false);
  s = E.move(s, "f", { zone: "emz", index: 0 });
  s = E.move(s, "f", { zone: "hand" });
  assert.equal(s.hand.includes("f"), false);
  assert.ok(s.extra.some((c) => c.uid === "f"));
  const [a, b] = s.hand;
  s = E.move(s, "x", { zone: "mmz", index: 2 });
  s = E.attach(s, "x", a);
  s = E.attach(s, "x", b);
  assert.deepEqual(E.placed(s, "x").materials, [a, b]);
  s = E.move(s, a, { zone: "gy" }, "détaché");
  assert.deepEqual(E.placed(s, "x").materials, [b]);
  s = E.move(s, "x", { zone: "banished" });
  assert.ok(s.gy.includes(b), "les matériels restants vont au Cimetière");
  s = E.createToken(s, 4, 0, 0);
  const token = Object.keys(s.cards).find((u) => u.startsWith("token-"));
  s = E.move(s, token, { zone: "gy" });
  assert.equal(s.cards[token], undefined);
  assert.equal(s.mmz[4], null);
});

test("Zones : une carte par zone, Magie de Terrain remplacée, Invocation Normale et sacrifices", () => {
  let s = game([...main, card("t1", { frame: "spell", race: "Field" }), card("t2", { frame: "spell", race: "Field" }), card("big", { level: 7 })]);
  const [a, b, c] = s.hand;
  s = E.move(s, a, { zone: "mmz", index: 0 });
  assert.equal(E.move(s, b, { zone: "mmz", index: 0 }), s, "zone occupée : déplacement refusé");
  s = E.move(s, "t1", { zone: "field" });
  s = E.move(s, "t2", { zone: "field" });
  assert.equal(s.field.uid, "t2");
  assert.ok(s.gy.includes("t1"));
  assert.equal(E.tributesFor(s.cards.big), 2);
  assert.equal(E.tributesFor(card("l6", { level: 6 })), 1);
  assert.equal(E.tributesFor(card("x", { frame: "xyz", extra: true, level: 8 })), 0);
  s = E.move(s, b, { zone: "mmz", index: 1 });
  s = E.normalSummon(s, "big", 2, false, [a, b]);
  assert.deepEqual([s.mmz[0], s.mmz[1], s.mmz[2].uid, s.normalSummon], [null, null, "big", true]);
  s = E.normalSummon(s, c, 3, true);
  assert.deepEqual([s.mmz[3].faceUp, s.mmz[3].defense], [false, true]);
  assert.match(s.log.at(-1), /déjà utilisée/);
  s = E.changePosition(s, c);
  assert.deepEqual([s.mmz[3].faceUp, s.mmz[3].defense], [true, false]);
});

test("Deck : dessus, dessous, mélange, excavation, nouvelle main ; points de vie", () => {
  let s = game(main);
  const h = s.hand[0];
  s = E.move(s, h, { zone: "deck", at: "top" });
  assert.equal(s.deck[0], h);
  s = E.move(s, s.hand[0], { zone: "deck", at: "bottom" });
  assert.equal(s.deck.length, 7);
  s = E.mill(s, 3);
  assert.equal(s.gy.length, 3);
  s = E.redraw(s);
  assert.equal(s.hand.length, 5);
  s = E.adjustLp(s, "opponent", -9000);
  assert.equal(s.lp.opponent, 0);
  const cards = E.cardsFromEntries([
    { key: "a", quantity: 2, section: "main", card: { name: "A", frameType: "effect_pendulum", level: 4, atk: 1, def: 2 } },
    { key: "b", quantity: 1, section: "extra", card: { name: "B", frameType: "link", level: 0, atk: 2000 } },
    { key: "c", quantity: 3, section: "side", card: { name: "C", frameType: "spell" } },
    { key: "d", quantity: 1, disabled: true, section: "main", card: { name: "D", frameType: "spell" } },
  ]);
  assert.deepEqual(cards.map((c) => [c.uid, c.pendulum, c.extra, c.def]), [["a#0", true, false, 2], ["a#1", true, false, 2], ["b#0", false, true, null]]);
});
