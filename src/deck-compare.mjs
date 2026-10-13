// Compares two decks card by card, all sections and artworks combined. Konami
// IDs identify reprints across languages; other cards use their password.
const identity = (card) => (card.konami_id ? `k${card.konami_id}` : `c${card.id}`);

function totals(deck) {
  const cards = new Map();
  for (const e of deck.entries) {
    if (e.disabled === true) continue;
    const id = identity(e.card);
    const row = cards.get(id) || { name: e.card.name, card: e.card, quantity: 0 };
    row.quantity += e.quantity;
    cards.set(id, row);
  }
  return cards;
}

export function compareDecks(a, b) {
  const left = totals(a),
    right = totals(b);
  const common = [],
    onlyA = [],
    onlyB = [];
  for (const [id, row] of left) {
    const other = right.get(id);
    if (other) common.push({ name: row.name, card: row.card, a: row.quantity, b: other.quantity });
    else onlyA.push({ name: row.name, card: row.card, quantity: row.quantity });
  }
  for (const [id, row] of right)
    if (!left.has(id)) onlyB.push({ name: row.name, card: row.card, quantity: row.quantity });
  const byName = (x, y) => x.name.localeCompare(y.name, "fr");
  return { common: common.sort(byName), onlyA: onlyA.sort(byName), onlyB: onlyB.sort(byName) };
}
