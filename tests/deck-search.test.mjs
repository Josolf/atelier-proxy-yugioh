import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createDeckSearch, relativeDate, legality, normalizeQuery } from "../server/deck-search.mjs";

const NOW = Date.parse("2026-10-18T12:00:00Z");
const cards = [
  { id: 1, name: "Floraison", name_en: "Ash Blossom", konami_id: 101, card_images: [{ id: 1 }, { id: 11 }], archetype: null },
  { id: 2, name: "Dragon Ryzéal", name_en: "Ryzeal Dragon", konami_id: 102, card_images: [{ id: 2 }], archetype: "Ryzeal" },
  { id: 3, name: "Pot", name_en: "Pot", konami_id: 103, card_images: [{ id: 3 }], archetype: null, frameType: "spell" },
];
const catalog = { get: async () => cards };
const list = { available: true, byKonami: { 103: 1 } };

test("Recherche de decks : dates relatives, contrôle banlist et paramètres bornés", () => {
  assert.equal(relativeDate("3 days ago", NOW), new Date(NOW - 3 * 86400000).toISOString());
  assert.equal(relativeDate("an hour ago", NOW), new Date(NOW - 3600000).toISOString());
  assert.equal(relativeDate(null, NOW), null);
  const lookup = new Map(cards.flatMap((c) => c.card_images.map((i) => [i.id, c])));
  assert.deepEqual(legality({ main: [3, 3, 1], extra: [], side: [] }, lookup, list), { status: "illegal", issues: [{ name: "Pot", copies: 2, limit: 1 }], unknown: 0 });
  assert.equal(legality({ main: [1, 11, 999], extra: [], side: [] }, lookup, list).status, "unknown");
  assert.equal(legality({ main: [3], extra: [], side: [] }, lookup, { available: false }).status, "unknown");
  const q = normalizeQuery({ name: "a|b<c>", category: "nope", sort: "views", cards: "1,x,2", legality: "maybe" });
  assert.deepEqual([q.name, q.category, q.sort, q.cards, q.legality], ["a b c", "all", "views", [1, 2], "any"]);
});

test("Recherche de decks : YGOPRODeck traduit les filtres, Master Duel Meta résout ses cartes, critères vérifiés localement", async () => {
  const urls = [];
  const fetcher = async (url) => {
    urls.push(url);
    if (url.startsWith("https://ygoprodeck.com"))
      return new Response(JSON.stringify([
        { deckNum: 7, deck_name: "Ryzeal", username: "a", format: "Tournament Meta Decks", submit_date: "2 days ago", edit_date: null, deck_views: 9, tournamentName: "YCS", tournamentPlacement: "Top 8", tournamentPlayerCount: 900, pretty_url: "ryzeal-7", cover_card: 2, main_deck: "[2,2,1,3]", extra_deck: "[]", side_deck: "[]" },
        { deckNum: 8, deck_name: "Sans Floraison", username: "b", format: "Meta Decks", submit_date: "1 day ago", main_deck: "[2,3,3]", extra_deck: "[]", side_deck: "[]" },
      ]));
    if (url.includes("deck-types")) return new Response(JSON.stringify([{ _id: "t1", name: "Ryzeal" }]));
    if (url.includes("cards?name=")) return new Response(JSON.stringify([{ _id: "c".repeat(24) }]));
    if (url.includes("cards?")) return new Response(JSON.stringify([{ _id: "c".repeat(24), konamiID: "1" }, { _id: "d".repeat(24), konamiID: "2" }]));
    return new Response(JSON.stringify([{ _id: "m1", deckType: { name: "Ryzeal" }, author: { username: "z" }, created: "2026-10-17T00:00:00Z", url: "/x/", tournamentNumber: 3, main: [{ card: { _id: "c".repeat(24) }, amount: 3 }, { card: { _id: "d".repeat(24) }, amount: 2 }], extra: [], side: [] }]));
  };
  const search = createDeckSearch({ cache: await mkdtemp(path.join(os.tmpdir(), "atelier-search-")), catalog, banlist: async () => list, projected: async () => list, fetcher, now: () => NOW });
  const ygo = await search.search("ygoprodeck", { archetype: "Ryzeal", cards: "1", category: "tournaments", sort: "updated", period: "week" });
  const url = decodeURIComponent(urls[0]);
  for (const part of ["_sft_post_tag=Ryzeal", "cardcode=Ash Blossom", "_sft_category=Tournament Meta Decks", "sort=Updated", "from=2026-10-11"]) assert.ok(url.includes(part), part);
  assert.deepEqual(ygo.decks.map((d) => d.key), ["ygo:7"], "le deck sans la carte demandée est écarté");
  assert.equal(ygo.hidden, 1);
  const [deck] = ygo.decks;
  assert.deepEqual([deck.counts.main, deck.event.placement, deck.legality.status, deck.url], [4, "Top 8", "legal", "https://ygoprodeck.com/deck/ryzeal-7"]);
  const legal = await search.search("ygoprodeck", { legality: "current" });
  assert.deepEqual(legal.decks.map((d) => d.key), ["ygo:7"], "Pot ×2 au-dessus de sa limite");
  const mdm = await search.search("mdm", { archetype: "Ryzeal", cards: "1", category: "tournaments" });
  assert.deepEqual(mdm.decks[0].sections.main, [1, 1, 1, 2, 2]);
  assert.equal(mdm.decks[0].legality.status, "master-duel");
  assert.ok(urls.some((u) => decodeURIComponent(u).includes("tournamentNumber[$exists]=true") && u.includes("deckType=t1") && u.includes("main.card=")));
  assert.match((await search.search("mdm", { sort: "views" })).notice, /consultations/);
  assert.deepEqual((await search.archetypes("ryz")).map((a) => a.name), ["Ryzeal"]);
  await assert.rejects(() => search.search("nexus", {}), /Source inconnue/);
});

test("Navigateur : fusion des sources dans l’ordre, sans afficher un deck qu’une page non chargée devrait précéder", async () => {
  const { mergeSources } = await import("../src/app/useDeckBrowser.ts");
  const deck = (key, day) => ({ key, created: `2026-10-${String(day).padStart(2, "0")}T00:00:00Z`, updated: null, views: day });
  const states = {
    ygoprodeck: { decks: [deck("y1", 18), deck("y2", 10)], next: 20 },
    mdm: { decks: [deck("m1", 15), deck("m2", 14)], next: 1 },
  };
  assert.deepEqual(mergeSources(states, "new").visible.map((d) => d.key), ["y1", "m1", "m2"], "y2 attend la page suivante de Master Duel Meta");
  states.mdm.next = null;
  assert.deepEqual(mergeSources(states, "new").visible.map((d) => d.key), ["y1", "m1", "m2", "y2"]);
});
