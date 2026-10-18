import { load } from "cheerio";
import { validateSections, parseYdke } from "../src/deck-transfer.mjs";
export function deckLink(value) {
  let u;
  try {
    u = new URL(value);
  } catch {
    throw Error("Lien de deck invalide.");
  }
  if (u.protocol !== "https:" || u.port || u.username || u.password)
    throw Error("Utilisez un lien HTTPS de partage public.");
  if (
    ["ygoprodeck.com", "www.ygoprodeck.com"].includes(u.hostname) &&
    /^\/deck\/[a-z0-9-]+-\d+\/?$/i.test(u.pathname)
  )
    return { site: "ygoprodeck", url: "https://ygoprodeck.com" + u.pathname };
  if (
    u.hostname === "duelingnexus.com" &&
    /^\/editor\/[a-f0-9]{32}\/?$/i.test(u.pathname)
  )
    return { site: "nexus", url: "https://duelingnexus.com" + u.pathname };
  // Master Duel Meta "Top Decks" (tournament and ranked decks published on the site).
  if (
    ["masterduelmeta.com", "www.masterduelmeta.com"].includes(u.hostname) &&
    /^\/top-decks(\/[a-z0-9_-]+){2,8}\/?$/i.test(u.pathname)
  )
    return { site: "mdm", path: u.pathname.replace(/^\/top-decks/i, "").replace(/\/?$/, "/") };
  // Duelingbook protects deck loading against automated access: use its own export.
  if (["duelingbook.com", "www.duelingbook.com"].includes(u.hostname))
    throw Error(
      "Duelingbook ne permet pas la lecture automatique de ses decks. Dans Duelingbook, ouvrez le deck puis « Download Deck » : choisissez YDKe et collez le lien ydke:// ici, ou choisissez YDK et importez le fichier.",
    );
  throw Error(
    "Lien non pris en charge. Collez un lien de deck YGOPRODeck, Master Duel Meta (Top Decks), de partage Dueling Nexus ou YDKe. Les autres sites peuvent être importés via un fichier .ydk.",
  );
}
export function parseDeckPage(html, site) {
  const $ = load(html);
  if (site === "nexus") {
    for (const script of $("script").toArray()) {
      const text = $(script).text();
      const m = text.match(/^\s*var\s+Deck\s*=\s*(\{[\s\S]*\})\s*;?\s*$/);
      if (m) return validateSections(JSON.parse(m[1]));
    }
    throw Error(
      "Deck Nexus inaccessible ou privé. Activez « Share Deck – Anyone With Link », ou importez son fichier YDK.",
    );
  }
  const deck = { name: $("h1").first().text().trim() };
  // The site's own export data explicitly includes empty sections that its HTML hides.
  // Read JSON literals only; never execute JavaScript from a remote page.
  for (const script of $("script").toArray()) {
    const source = $(script).text();
    if (!/\bvar\s+maindeckjs\s*=/.test(source)) continue;
    for (const section of ["main", "extra", "side"]) {
      const match = source.match(
        new RegExp(
          "\\bvar\\s+" + section + "deckjs\\s*=\\s*'([^'\\r\\n]*)'\\s*;",
        ),
      );
      if (!match)
        throw Error(
          "Données d’export YGOPRODeck incomplètes. Utilisez son fichier YDK.",
        );
      const ids = JSON.parse(match[1]);
      if (!Array.isArray(ids)) throw Error("Section de deck invalide.");
      deck[section] = ids.map((id) =>
        typeof id === "string" && /^\d+$/.test(id) ? Number(id) : id,
      );
    }
    return validateSections(deck);
  }
  for (const section of ["main", "extra", "side"]) {
    const block = $("#" + section + "_deck");
    if (block.length !== 1)
      throw Error(
        "Page YGOPRODeck incomplète : une section manque. Essayez le fichier YDK du site.",
      );
    deck[section] = block
      .find("a.ygodeckcard")
      .map((_, a) => {
        const href = $(a).attr("href");
        const m = href?.match(/^\/card\/\?search=(\d+)$/);
        if (!m) throw Error("Identifiant de carte illisible.");
        return Number(m[1]);
      })
      .get();
    const declared = block
      .find("h4")
      .first()
      .text()
      .match(/\((\d+) Card Deck\)/i);
    if (declared && Number(declared[1]) !== deck[section].length)
      throw Error("Nombre de cartes incohérent : import interrompu.");
  }
  return validateSections(deck);
}
export async function importDeckLink(value, fetcher = fetch) {
  if (typeof value !== "string" || value.length > 12000)
    throw Error("Lien invalide.");
  if (value.trim().startsWith("ydke://")) return parseYdke(value);
  const target = deckLink(value.trim());
  if (target.site === "mdm") return importMasterDuelMeta(target.path, fetcher);
  return parseDeckPage(await download(target.url, fetcher), target.site);
}

const MDM_API = "https://www.masterduelmeta.com/api/v1/";
// Master Duel Meta lists cards by its own IDs; its card API gives each password
// ("konamiID"). The deck is rejected rather than imported with missing cards.
async function importMasterDuelMeta(path, fetcher) {
  let deck = JSON.parse(await download(MDM_API + "top-decks?" + new URLSearchParams({ url: path, limit: "1" }), fetcher));
  if (Array.isArray(deck)) deck = deck[0];
  if (!deck || !Array.isArray(deck.main))
    throw Error("Deck Master Duel Meta introuvable. Copiez le lien complet de la page du deck (Top Decks).");
  return parseMasterDuelMeta(deck, async (ids) =>
    JSON.parse(await download(MDM_API + "cards?" + new URLSearchParams({ "_id[$in]": ids.join(","), fields: "name,konamiID", limit: "200" }), fetcher)),
  );
}
export async function parseMasterDuelMeta(deck, lookup) {
  const rows = { main: deck.main, extra: deck.extra || [], side: deck.side || [] };
  const ids = [...new Set(Object.values(rows).flat().map((row) => row?.card?._id))];
  if (!ids.length || ids.some((id) => typeof id !== "string" || !/^[a-f0-9]{24}$/.test(id)))
    throw Error("Données Master Duel Meta illisibles : import interrompu.");
  const cards = await lookup(ids);
  const passwords = new Map((Array.isArray(cards) ? cards : []).map((c) => [c._id, Number(c.konamiID)]));
  const missing = Object.values(rows).flat().filter((row) => !Number.isSafeInteger(passwords.get(row.card._id)) || passwords.get(row.card._id) < 1);
  if (missing.length)
    throw Error(`Cartes sans numéro officiel sur Master Duel Meta : ${[...new Set(missing.map((r) => r.card.name))].join(", ")}. Aucun deck importé ; utilisez l’export YDK du site.`);
  const result = { name: [deck.deckType?.name, deck.author?.username].filter(Boolean).join(" · ") || "Deck Master Duel Meta" };
  for (const [section, list] of Object.entries(rows))
    result[section] = list.flatMap((row) => {
      if (!Number.isInteger(row.amount) || row.amount < 1 || row.amount > 3) throw Error("Quantité invalide dans le deck Master Duel Meta.");
      return Array(row.amount).fill(passwords.get(row.card._id));
    });
  return validateSections(result);
}

async function download(url, fetcher) {
  const response = await fetcher(url, {
    signal: AbortSignal.timeout(20000),
    redirect: "error",
    headers: { "User-Agent": "AtelierProxy/1.0 (public deck import)" },
  });
  if (!response.ok)
    throw Error(
      `Deck inaccessible (${response.status}). Vérifiez son partage public ou importez son fichier YDK.`,
    );
  const reader = response.body.getReader();
  let size = 0;
  const chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 3000000) {
      await reader.cancel();
      throw Error("Page trop volumineuse.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
