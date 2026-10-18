import { readFile } from "node:fs/promises";
import path from "node:path";
import { atomicJson } from "./catalog-sources.mjs";
import { indexCards } from "./catalog-merge.mjs";
import { normalize } from "../src/domain.mjs";

// Deck browser: one search, several public sources. Each source is paged on its
// own (the client merges them in date order); every deck is returned with its
// full card lists and a banlist check computed from the French catalog.
const YGO = "https://ygoprodeck.com/api/decks/getDecks.php?";
const MDM = "https://www.masterduelmeta.com/api/v1/";
const DAY = 86400000;
export const SOURCES = { ygoprodeck: "YGOPRODeck", mdm: "Master Duel Meta" };
// key → YGOPRODeck category, Master Duel Meta participation, TCG banlist relevance.
export const CATEGORIES = {
  all: { label: "Tous les decks", ygo: null, mdm: "all", tcg: false },
  tournaments: { label: "Tournois (TCG et Master Duel)", ygo: "Tournament Meta Decks", mdm: "tournament", tcg: true },
  tcg_meta: { label: "Méta TCG", ygo: "meta decks", mdm: null, tcg: true },
  master_duel: { label: "Master Duel", ygo: "master duel decks", mdm: "all", tcg: false },
  ocg: { label: "Tournois OCG", ygo: "Tournament Meta Decks OCG", mdm: null, tcg: false },
  genesys: { label: "Genesys", ygo: "genesys decks", mdm: null, tcg: false },
  casual: { label: "Fun / casual", ygo: "fun/casual decks", mdm: null, tcg: true },
  non_meta: { label: "Non méta", ygo: "non-meta decks", mdm: null, tcg: true },
  theorycrafting: { label: "Théorie (nouvelles cartes)", ygo: "theorycrafting decks", mdm: null, tcg: false },
  anime: { label: "Decks de l’anime", ygo: "anime decks", mdm: null, tcg: false },
  goat: { label: "Format Goat", ygo: "goat format decks", mdm: null, tcg: false },
  edison: { label: "Format Edison", ygo: "edison format decks", mdm: null, tcg: false },
};
export const SORTS = { new: "Plus récents", updated: "Récemment mis à jour", old: "Plus anciens", views: "Les plus consultés" };
const PERIODS = { any: 0, week: 7, month: 31, quarter: 92, year: 366 };

const ids = (value) =>
  String(value || "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isSafeInteger(n) && n > 0)
    .slice(0, 6);
export function normalizeQuery(raw = {}) {
  const text = (v, n = 60) => String(v || "").replace(/[|<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
  return {
    name: text(raw.name),
    archetype: text(raw.archetype),
    author: text(raw.author, 40),
    cards: ids(raw.cards),
    exclude: ids(raw.exclude),
    category: Object.hasOwn(CATEGORIES, raw.category) ? raw.category : "all",
    sort: Object.hasOwn(SORTS, raw.sort) ? raw.sort : "new",
    period: Object.hasOwn(PERIODS, raw.period) ? raw.period : "any",
    legality: ["current", "next"].includes(raw.legality) ? raw.legality : "any",
  };
}

// YGOPRODeck only gives relative dates ("3 days ago"): converted to an
// approximate timestamp so both sources can be merged in one order.
export function relativeDate(text, now = Date.now()) {
  const m = String(text || "").match(/^(\d+|an?)\s+(second|minute|hour|day|week|month|year)s?\s+ago$/i);
  if (!m) return null;
  const n = /^an?$/i.test(m[1]) ? 1 : Number(m[1]);
  const unit = { second: 1000, minute: 60000, hour: 3600000, day: DAY, week: 7 * DAY, month: 30.44 * DAY, year: 365.25 * DAY }[m[2].toLowerCase()];
  return new Date(now - n * unit).toISOString();
}
const parseIds = (value) => {
  try {
    const list = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(list) ? list.map(Number).filter((n) => Number.isSafeInteger(n) && n > 0) : [];
  } catch {
    return [];
  }
};

// Banlist check on active copies of every section, by Konami ID.
export function legality(sections, lookup, list) {
  if (!list?.available) return { status: "unknown", issues: [] };
  const counts = new Map();
  let unknown = 0;
  for (const id of [...sections.main, ...sections.extra, ...sections.side]) {
    const card = lookup.get(id);
    if (!card?.konami_id) {
      unknown++;
      continue;
    }
    const row = counts.get(card.konami_id) || { name: card.name, copies: 0, konami: card.konami_id };
    row.copies++;
    counts.set(card.konami_id, row);
  }
  const issues = [...counts.values()]
    .map((row) => ({ ...row, limit: list.byKonami?.[row.konami] ?? 3 }))
    .filter((row) => row.copies > row.limit)
    .map(({ name, copies, limit }) => ({ name, copies, limit }));
  return { status: issues.length ? "illegal" : unknown ? "unknown" : "legal", issues, unknown };
}

export function createDeckSearch({ cache, catalog, banlist, projected, fetcher = fetch, now = Date.now }) {
  const responses = new Map();
  let queue = Promise.resolve();
  // One request at a time per server, 250 ms apart; responses kept 5 minutes.
  function getJson(url) {
    const hit = responses.get(url);
    if (hit && now() - hit.time < 5 * 60000) return hit.value;
    const job = queue.then(async () => {
      const response = await fetcher(url, {
        signal: AbortSignal.timeout(20000),
        headers: { "User-Agent": "AtelierProxy/1.0 (deck browser)", Accept: "application/json" },
      });
      if (!response.ok) throw Error(`Source indisponible (${response.status}).`);
      const text = await response.text();
      if (text.length > 8000000) throw Error("Réponse trop volumineuse.");
      return JSON.parse(text);
    });
    queue = job.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 250)));
    const value = job.catch((e) => {
      responses.delete(url);
      throw e;
    });
    responses.set(url, { time: now(), value });
    if (responses.size > 300) responses.delete(responses.keys().next().value);
    return value;
  }

  // Master Duel Meta: its card IDs → passwords, remembered on disk.
  const cardFile = path.join(cache, "mdm-cards-v1.json");
  let mdmCards;
  async function passwords(cardIds) {
    mdmCards ||= readFile(cardFile, "utf8").then((s) => new Map(Object.entries(JSON.parse(s))), () => new Map());
    const known = await mdmCards;
    const missing = [...new Set(cardIds)].filter((id) => !known.has(id));
    for (let i = 0; i < missing.length; i += 150) {
      const chunk = missing.slice(i, i + 150);
      const cards = await getJson(MDM + "cards?" + new URLSearchParams({ "_id[$in]": chunk.join(","), fields: "konamiID", limit: "200" }));
      for (const c of Array.isArray(cards) ? cards : []) if (Number(c.konamiID) > 0) known.set(c._id, Number(c.konamiID));
    }
    if (missing.length) atomicJson(cardFile, Object.fromEntries(known)).catch(() => {});
    return known;
  }
  let deckTypes;
  async function mdmDeckType(name) {
    if (!deckTypes || now() - deckTypes.time > DAY)
      deckTypes = { time: now(), list: await getJson(MDM + "deck-types?" + new URLSearchParams({ limit: "0", fields: "name" })) };
    const q = normalize(name);
    const list = Array.isArray(deckTypes.list) ? deckTypes.list : [];
    return list.find((t) => normalize(t.name) === q) || list.find((t) => normalize(t.name).includes(q) || q.includes(normalize(t.name)));
  }
  async function mdmCardId(card) {
    const found = await getJson(MDM + "cards?" + new URLSearchParams({ name: card.name_en || card.name, fields: "_id", limit: "1" }));
    return Array.isArray(found) ? found[0]?._id : found?._id;
  }

  async function fromYgoprodeck(q, cursor, cards, excluded) {
    const category = CATEGORIES[q.category];
    let url = YGO + "offset=" + cursor;
    const add = (key, value) => (url += "&" + key + "=" + encodeURIComponent(value));
    if (q.name) add("name", q.name);
    if (q.archetype) add("_sft_post_tag", q.archetype);
    if (q.author) add("author", q.author);
    // The site separates several card names with "|".
    if (cards.length) url += "&cardcode=" + cards.map((c) => encodeURIComponent(c.name_en || c.name)).join("%7C");
    if (excluded.length) url += "&notcardcode=" + excluded.map((c) => encodeURIComponent(c.name_en || c.name)).join("%7C");
    if (category.ygo) add("_sft_category", category.ygo);
    if (q.sort !== "new") add("sort", { old: "Date", updated: "Updated", views: "Deck Views" }[q.sort]);
    if (PERIODS[q.period]) add("from", new Date(now() - PERIODS[q.period] * DAY).toISOString().slice(0, 10));
    if (q.legality === "current" && category.tcg) url += "&banlist";
    const decks = await getJson(url);
    if (!Array.isArray(decks)) return { decks: [], next: null };
    return {
      next: decks.length >= 20 ? cursor + 20 : null,
      decks: decks.map((d) => ({
        key: "ygo:" + d.deckNum,
        source: "ygoprodeck",
        name: d.deck_name || "Deck sans nom",
        author: d.username || "",
        category: d.format || "",
        created: relativeDate(d.submit_date, now()),
        updated: relativeDate(d.edit_date, now()),
        approximate: true,
        views: Number(d.deck_views) || 0,
        event: d.tournamentName ? { name: d.tournamentName, placement: d.tournamentPlacement || "", players: Number(d.tournamentPlayerCount) || null } : null,
        url: "https://ygoprodeck.com/deck/" + encodeURIComponent(d.pretty_url || d.deckNum),
        cover: Number(d.cover_card) || null,
        sections: { main: parseIds(d.main_deck), extra: parseIds(d.extra_deck), side: parseIds(d.side_deck) },
        masterDuel: /master duel/i.test(d.format || ""),
      })),
    };
  }

  async function fromMasterDuelMeta(q, cursor, cards) {
    const mode = CATEGORIES[q.category].mdm;
    if (!mode) return { decks: [], next: null };
    if (q.sort === "views") return { decks: [], next: null, notice: "Master Duel Meta ne publie pas le nombre de consultations : ses decks sont exclus de ce tri." };
    if (q.author) return { decks: [], next: null, notice: "Master Duel Meta : la recherche par auteur n’est pas disponible." };
    if (q.legality !== "any") return { decks: [], next: null, notice: "Les decks Master Duel suivent la banlist du jeu Master Duel : exclus du filtre banlist TCG." };
    const params = { limit: "20", page: String(cursor + 1), sort: q.sort === "old" ? "created" : "-created" };
    const archetype = q.archetype || q.name;
    if (archetype) {
      const type = await mdmDeckType(archetype);
      if (!type) return { decks: [], next: null, notice: q.archetype ? `Master Duel Meta ne connaît pas l’archétype « ${q.archetype} ».` : "Master Duel Meta : recherchez par archétype ou par carte." };
      params.deckType = type._id;
    }
    if (cards.length) {
      const first = cards[0];
      const id = await mdmCardId(first);
      if (!id) return { decks: [], next: null, notice: `Master Duel Meta ne connaît pas « ${first.name} ».` };
      params[/fusion|synchro|xyz|link/i.test(first.frameType || "") ? "extra.card" : "main.card"] = id;
    }
    if (mode === "tournament") params["tournamentNumber[$exists]"] = "true";
    if (PERIODS[q.period]) params["created[$gte]"] = new Date(now() - PERIODS[q.period] * DAY).toISOString().slice(0, 10);
    let decks = await getJson(MDM + "top-decks?" + new URLSearchParams(params));
    if (!Array.isArray(decks)) decks = decks ? [decks] : [];
    const known = await passwords(decks.flatMap((d) => [...(d.main || []), ...(d.extra || []), ...(d.side || [])].map((r) => r.card?._id).filter(Boolean)));
    const section = (rows = []) => rows.flatMap((r) => Array(Math.min(3, Math.max(0, r.amount | 0))).fill(known.get(r.card?._id) || 0)).filter(Boolean);
    return {
      next: decks.length >= 20 ? cursor + 1 : null,
      decks: decks.map((d) => ({
        key: "mdm:" + d._id,
        source: "mdm",
        name: d.deckType?.name || "Deck Master Duel",
        author: d.author?.username || "",
        category: "Master Duel",
        created: d.created || null,
        updated: null,
        approximate: false,
        views: null,
        event: d.tournamentNumber != null ? { name: "Tournoi Master Duel Meta", placement: "", players: null } : d.rankedType?.name ? { name: d.rankedType.name, placement: "", players: null } : null,
        url: "https://www.masterduelmeta.com/top-decks" + d.url,
        cover: known.get((d.main || [])[0]?.card?._id) || null,
        sections: { main: section(d.main), extra: section(d.extra), side: section(d.side) },
        masterDuel: true,
      })),
    };
  }

  return {
    async search(source, raw, cursor = 0) {
      if (!Object.hasOwn(SOURCES, source)) throw Error("Source inconnue.");
      const q = normalizeQuery(raw);
      const all = await catalog.get();
      const lookup = indexCards(all);
      const pick = (list) => list.map((id) => lookup.get(id)).filter(Boolean);
      const cards = pick(q.cards), excluded = pick(q.exclude);
      const page = source === "ygoprodeck" ? await fromYgoprodeck(q, cursor, cards, excluded) : await fromMasterDuelMeta(q, cursor, cards);
      const list = q.legality === "next" ? await projected() : await banlist();
      const has = (deck, card) => [...deck.sections.main, ...deck.sections.extra, ...deck.sections.side].some((id) => lookup.get(id)?.id === card.id);
      let hidden = 0;
      const decks = page.decks
        .map((deck) => ({
          ...deck,
          counts: { main: deck.sections.main.length, extra: deck.sections.extra.length, side: deck.sections.side.length },
          // Master Duel has its own banlist: never judged against the TCG list.
          legality: deck.masterDuel ? { status: "master-duel", issues: [] } : legality(deck.sections, lookup, list),
        }))
        // Sources filter loosely (names, single card): confirm every criterion locally.
        .filter((deck) => {
          const keep = deck.counts.main > 0 && cards.every((c) => has(deck, c)) && !excluded.some((c) => has(deck, c)) && (q.legality === "any" || deck.legality.status === "legal");
          if (!keep) hidden++;
          return keep;
        });
      return { decks, next: page.next, hidden, notice: page.notice || "" };
    },
    // Every archetype of the catalog with its card count and a few French card
    // names, so the picker can be searched in French too.
    async allArchetypes() {
      const all = await catalog.get();
      const groups = new Map();
      for (const card of all) {
        if (!card.archetype) continue;
        const g = groups.get(card.archetype) || { name: card.archetype, count: 0, fr: [] };
        g.count++;
        if (card.language === "fr" && card.name !== card.name_en) g.fr.push(card.name);
        groups.set(card.archetype, g);
      }
      return [...groups.values()]
        .map((g) => ({ ...g, fr: [...new Set(g.fr)].sort((x, y) => x.length - y.length).slice(0, 3) }))
        .sort((x, y) => x.name.localeCompare(y.name, "en", { sensitivity: "base" }));
    },
    // Archetype suggestions: English names, also found through French card names.
    async archetypes(text) {
      const q = normalize(text);
      if (q.length < 2) return [];
      const all = await catalog.get();
      const found = new Map();
      for (const card of all) {
        if (!card.archetype) continue;
        const direct = normalize(card.archetype).includes(q);
        const viaName = !direct && normalize(card.name).includes(q);
        if ((direct || viaName) && !found.has(card.archetype)) found.set(card.archetype, { name: card.archetype, example: viaName ? card.name : "", score: direct ? (normalize(card.archetype).startsWith(q) ? 0 : 1) : 2 });
        if (found.size > 60) break;
      }
      return [...found.values()].sort((a, b) => a.score - b.score || a.name.localeCompare(b.name)).slice(0, 6);
    },
  };
}
