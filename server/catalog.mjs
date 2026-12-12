import { readFile } from "node:fs/promises";
import path from "node:path";
import { atomicJson, sourceLoader } from "./catalog-sources.mjs";
import { mergeCatalog, searchCards, suggestCards, isExactSearch, applyFrench, indexCards, matchesFilters, hasFilters } from "./catalog-merge.mjs";
import { officialFrench } from "./official-fr.mjs";
import {yugipediaFrench} from './yugipedia-fr.mjs';
import {hasOfficialFrench,textSnapshot} from '../src/card-language.mjs';
import {provisionalFrench} from './french-fallbacks.mjs';

export function createCatalog({
  cache,
  loadSources = sourceLoader(cache),
  official = officialFrench(cache),
  wiki = yugipediaFrench(cache),
  now = Date.now,
  ttl = 24 * 3600000,
  searchBudget = 2500,
  readSnapshot,
  saveSnapshot,
} = {}) {
  const file = path.join(cache, "catalog-v3.json");
  let searchGeneration = 0;
  let snapshot,
    cards = [],
    byId = new Map(),
    pending,
    nextAttempt = 0,
    lastAttempt = -Infinity,
    lastError = "";
  let initial;
  async function rebuild() {
    cards = mergeCatalog(snapshot, await official.entries(), await wiki.entries?.() || []);
    byId = indexCards(cards);
  }
  function status() {
    return {
      state: pending
        ? "refreshing"
        : !snapshot
          ? lastError
            ? "error"
            : "idle"
          : lastError
            ? "offline"
            : snapshot.warnings?.length
              ? "degraded"
              : "ready",
      updatedAt: snapshot?.updatedAt
        ? new Date(snapshot.updatedAt).toISOString()
        : null,
      total: cards.length,
      french: cards.filter((c) => c.language === "fr").length,
      warnings: snapshot?.warnings || [],
      error: lastError,
    };
  }
  async function init() {
    if (!initial)
      initial = (async () => {
        try {
          const saved = readSnapshot
            ? await readSnapshot()
            : JSON.parse(await readFile(file, "utf8"));
          if (
            saved?.version === 3 &&
            saved.english?.length &&
            Array.isArray(saved.french) &&
            Array.isArray(saved.community)
          ) {
            snapshot = saved;
            await rebuild();
          }
        } catch {
          /* A broken/missing snapshot never overwrites the previous file. */
        }
      })();
    return initial;
  }
  async function refresh(force = false) {
    await init();
    if (pending) return pending;
    // Share in-flight work and rate-limit manual clicks across browser windows.
    if (force && now() - lastAttempt < 30000) return status();
    lastAttempt = now();
    pending = (async () => {
      try {
        const candidate = await loadSources(snapshot);
        if (
          !candidate?.english?.length ||
          !Array.isArray(candidate.french) ||
          !Array.isArray(candidate.community)
        )
          throw new Error("Catalogue reçu invalide.");
        const next = { ...candidate, version: 3, updatedAt: now() };
        const merged = mergeCatalog(next, await official.entries(), await wiki.entries?.() || []);
        if (saveSnapshot) await saveSnapshot(next);
        else await atomicJson(file, next);
        snapshot = next;
        cards = merged;
        byId = indexCards(cards);
        lastError = "";
        official.resetFailures();
        nextAttempt = now() + (snapshot.warnings?.length ? 5 * 60000 : ttl);
      } catch (e) {
        lastError = e.message;
        nextAttempt = now() + 5 * 60000;
        if (!snapshot) throw e;
      } finally {
        pending = undefined;
      }
      return status();
    })();
    return pending;
  }
  async function get() {
    await init();
    if (!snapshot) {
      if (lastError && now() < nextAttempt) throw new Error(lastError);
      await refresh();
      return cards;
    }
    if (
      now() >= nextAttempt &&
      (lastError ||
        snapshot.warnings?.length ||
        now() - snapshot.updatedAt >= ttl)
    )
      refresh().catch(() => {});
    return cards;
  }
  async function resolveMany(found, retryFrench = false, lookup = {}) {
    return Promise.all(
      found.map(async (card) => {
        if (
          card.language === "fr" &&
          // Community French may have provisional names or flattened layout.
          // It must not prevent an official lookup, even during ordinary import.
          hasOfficialFrench(card) &&
          !card.translationNotice &&
          (card.textSource !== "Konami FR" ||
            now() - (card.textUpdatedAt || 0) < 7 * 86400000)
        )
          return card;
        const text = await official.resolve(card, {force:retryFrench, ...lookup}) || await wiki.resolve(card,{force:retryFrench, ...lookup});
        const translated = applyFrench(card, text);
        if (translated) {
          translated.aliases=[...new Set([...(card.aliases||[]),card.name])];
          // Mutating this catalog object does not mutate user decks (JSON copies).
          Object.assign(card, translated);
        }
        return card;
      }),
    );
  }
  return {
    get,
    status,
    refresh,
    async autocomplete(query) {
      await get();
      const direct=searchCards(cards,query);
      const approximate=direct.length===0;
      const found=approximate?suggestCards(cards,query):direct;
      return {data:found.slice(0,8).map(c=>({id:c.id,name:c.name,name_en:c.name_en})),approximate};
    },
    async textSources(id) {
      await get();
      const card=byId.get(id);
      if(!card)throw Error('Carte introuvable.');
      const [officialText,wikiText]=await Promise.all([official.resolve(card),wiki.resolve(card)]);
      const apiText=snapshot.french.find(c=>c.id===id);
      const community=snapshot.community.find(c=>c.id===id||c.id===card.beta_id);
      const sources=[officialText,apiText&&{...apiText,textSource:'YGOPRODeck FR',textSourceUrl:'https://ygoprodeck.com/api-guide/'},wikiText,community,provisionalFrench(card)]
        .map(t=>applyFrench(card,t)).filter(Boolean).map(c=>({key:c.textSource,...textSnapshot(c)}));
      sources.push({key:'YGOPRODeck EN',...card.englishText});
      return {sources,preferred:sources[0].key};
    },
    // Display names only, for any password (main, artwork or pre-release ID):
    // no official-text lookup, so a whole deck list answers instantly.
    async names(ids) {
      await get();
      return ids.flatMap((id) => {
        const card = byId.get(id);
        // The full card (French text, stats) also feeds the large hover preview.
        return card ? [{ id, cardId: card.id, name: card.name, name_en: card.name_en, frameType: card.frameType, konami_id: card.konami_id, card }] : [];
      });
    },
    async ids(ids, {retryFrench = false} = {}) {
      await get();
      const found = await resolveMany(
        [...new Set(ids.map((id) => byId.get(id)).filter(Boolean))], retryFrench,
      );
      return { data: found, total: found.length, catalog: status() };
    },
    async search(query, offset = 0, filters = {}) {
      await get();
      const nameOrder = new Intl.Collator("fr");
      // Filters alone list the catalog (e.g. every LIGHT level 4 monster).
      let matches = query.trim()
          ? searchCards(cards, query)
          : cards.filter((c) => matchesFilters(c, filters)).sort((a, b) => nameOrder.compare(a.name, b.name)),
        warning = "";
      if (
        query.trim() &&
        matches.length < 40 &&
        !matches.some(card=>isExactSearch(card,query)) &&
        query.trim().length >= 3 &&
        !/^\d+$/.test(query.trim())
      ) {
        // A new French name may exist at Konami before either translation feed.
        try {
          const officialMatches = await official.search(query);
          const names = new Map(
            officialMatches.map((c) => [c.konami_id, c.name]),
          );
          const extra = cards.filter((c) => names.has(c.konami_id));
          for (const card of extra)
            card.aliases = [
              ...new Set([...(card.aliases || []), names.get(card.konami_id)]),
            ];
          matches = [
            ...new Map([...matches, ...extra].map((c) => [c.id, c])).values(),
          ];
          if (officialMatches.length > extra.length)
            warning =
              "Certaines fiches officielles ne sont pas encore indexées par YGOPRODeck. Réessayez après une actualisation.";
        } catch (e) {
          warning = e.message;
        }
      }
      const approximate=matches.length===0&&!!query.trim();
      if(approximate)matches=suggestCards(cards,query);
      if(hasFilters(filters))matches=matches.filter(c=>matchesFilters(c,filters));
      // Official French lookups are queued one at a time (politeness towards
      // Konami and Yugipedia): a cold page of 40 results took 25-40 s. Answer
      // with the texts known after a short wait; the lookups go on in the
      // background, update the shared catalog objects and serve the next search.
      // They give way to the lookups someone waits for (adding a card to a
      // deck: ids()) and are dropped once a newer search replaces this one.
      const page = matches.slice(offset, offset + 40);
      const generation = ++searchGeneration;
      const resolving = resolveMany(page, false, { background: true, skip: () => generation !== searchGeneration }).catch(() => page);
      const data = await Promise.race([resolving, new Promise((r) => setTimeout(() => r(page), searchBudget).unref?.())]);
      return { data, total: matches.length, catalog: status(), warning, approximate:approximate&&matches.length>0 };
    },
  };
}
