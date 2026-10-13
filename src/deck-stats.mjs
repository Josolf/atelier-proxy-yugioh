import { sectionOf } from "./deck-transfer.mjs";

const active = (entries, section) =>
  entries.filter((e) => e.disabled !== true && sectionOf(e) === section);
const kind = (card) => {
  const type = `${card.type || ""} ${card.frameType || ""}`.toLowerCase();
  return /spell/.test(type) ? "spell" : /trap/.test(type) ? "trap" : "monster";
};
export const ATTRIBUTE_LABELS = {
  DARK: "Ténèbres", LIGHT: "Lumière", EARTH: "Terre", WATER: "Eau",
  FIRE: "Feu", WIND: "Vent", DIVINE: "Divin",
};

function count(rows, key) {
  const result = new Map();
  for (const { card, quantity } of rows) {
    const value = key(card);
    if (value != null) result.set(value, (result.get(value) || 0) + quantity);
  }
  return result;
}

// Composition of the active Main Deck, as shown in the Statistics view.
export function deckStats(entries) {
  const main = active(entries, "main").map((e) => ({ card: e.card, quantity: e.quantity }));
  const size = main.reduce((n, r) => n + r.quantity, 0);
  const monsters = main.filter((r) => kind(r.card) === "monster");
  const kinds = count(main, kind);
  return {
    size,
    extra: active(entries, "extra").reduce((n, e) => n + e.quantity, 0),
    side: active(entries, "side").reduce((n, e) => n + e.quantity, 0),
    kinds: { monster: kinds.get("monster") || 0, spell: kinds.get("spell") || 0, trap: kinds.get("trap") || 0 },
    levels: [...count(monsters, (c) => c.level ?? null)].sort((a, b) => a[0] - b[0]),
    attributes: [...count(monsters, (c) => c.attribute || null)].sort((a, b) => b[1] - a[1]),
  };
}

function choose(n, k) {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}
// Probability of drawing at least `wanted` of `copies` cards in `hand` cards
// from a deck of `size` (hypergeometric distribution).
export function drawProbability(size, copies, hand, wanted = 1) {
  if (size <= 0 || copies <= 0) return 0;
  hand = Math.min(hand, size);
  let miss = 0;
  for (let k = 0; k < wanted; k++) miss += (choose(copies, k) * choose(size - copies, hand - k)) / choose(size, hand);
  return Math.max(0, Math.min(1, 1 - miss));
}

// One row per distinct Main Deck card: chance to open it first (5) or second (6).
export function openingOdds(entries) {
  const main = active(entries, "main");
  const size = main.reduce((n, e) => n + e.quantity, 0);
  const cards = new Map();
  for (const e of main) {
    const row = cards.get(e.card.name) || { name: e.card.name, copies: 0 };
    row.copies += e.quantity;
    cards.set(e.card.name, row);
  }
  return [...cards.values()]
    .map((row) => ({ ...row, first: drawProbability(size, row.copies, 5), second: drawProbability(size, row.copies, 6) }))
    .sort((a, b) => b.copies - a.copies || a.name.localeCompare(b.name, "fr"));
}
