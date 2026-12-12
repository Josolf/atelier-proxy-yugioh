import { load } from "cheerio";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { looksEnglish, normalize } from "../src/domain.mjs";
import { atomicJson } from "./catalog-sources.mjs";
import { politeQueue } from "./polite-queue.mjs";
import { normalizeCardText } from '../src/card-text.mjs';

const base = "https://www.db.yugioh-card.com/yugiohdb/card_search.action";
const tidy = (value) =>
  normalizeCardText(value)
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/\r/g, "")
    .replace(/[\t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();
export function parseOfficial(html, card) {
  const $ = load(html);
  $("br").replaceWith("\n");
  const imageUrl = $('meta[property="og:image"]').attr("content");
  if (
    !imageUrl ||
    Number(new URL(imageUrl).searchParams.get("cid")) !== card.konami_id
  )
    throw new Error("Identifiant officiel différent de la carte demandée.");
  const heading = $("#cardname h1").clone();
  heading.find("span").remove();
  const name = tidy(heading.text());
  const area = $(".CardText:not(.pen)").filter(
    (_, el) => tidy($(el).find(".text_title").text()) === "Texte de Carte",
  );
  const desc = tidy(area.find(".item_box_text .text_linebreak").text());
  if (!name || !desc || looksEnglish(desc))
    throw new Error("La fiche officielle française est absente ou incomplète.");
  const text = {
    id: card.id,
    name,
    desc,
    textSource: "Konami FR",
    textSourceUrl: `${base}?ope=2&cid=${card.konami_id}&request_locale=fr`,
    updatedAt: Date.now(),
  };
  if (card.frameType.includes("pendulum")) {
    text.pend_desc = tidy(
      $(".CardText.pen .pen_effect .text_linebreak").text(),
    );
    text.monster_desc = desc;
    if (!text.pend_desc || looksEnglish(text.pend_desc))
      throw new Error("Effet Pendule français officiel absent.");
    const scale = tidy($(".CardText.pen .pen_s .item_box_value").text()).match(
      /Échelle Pendule\s+(\d+)/,
    );
    if (!scale || Number(scale[1]) !== card.scale)
      throw new Error("Échelle Pendule différente entre les sources.");
  }
  return text;
}
export function parseOfficialSearch(html) {
  const $ = load(html);
  if (!$.text().includes("Résultats de Recherche"))
    throw new Error("La recherche officielle est indisponible.");
  return $("#card_list .t_row")
    .toArray()
    .flatMap((el) => {
      const row = $(el),
        value = row.find(".link_value").attr("value");
      const id = value && Number(new URL(value, base).searchParams.get("cid"));
      const name = tidy(row.find(".card_name").text());
      return id && name ? [{ konami_id: id, name }] : [];
    });
}
export function officialFrench(cache, fetcher = fetch, now = Date.now) {
  const file = path.join(cache, "official-fr-v1.json");
  const texts = new Map(),
    failed = new Map(),
    pending = new Map(),
    searches = new Map();
  const queue = politeQueue();
  let unavailableUntil = 0;
  const initialized = readFile(file, "utf8")
    .then((v) => {
      for (const text of JSON.parse(v).cards || []) texts.set(text.id, text);
    })
    .catch(() => {});
  function scheduled(key, url, parse, options = {}) {
    if (pending.has(key)) {
      const waiting = pending.get(key);
      if (!options.background) waiting.promote();
      return waiting.promise;
    }
    const { promise: job, promote } = queue.run(async () => {
      if (unavailableUntil > now())
        throw new Error(
          "Source officielle temporairement indisponible. Les résultats locaux restent accessibles.",
        );
      let response;
      try {
        response = await fetcher(url, {
          signal: AbortSignal.timeout(15000),
          headers: { "Accept-Language": "fr-FR,fr;q=0.9" },
        });
      } catch (e) {
        unavailableUntil = now() + 60000;
        throw e;
      }
      if (!response.ok) {
        if (response.status === 429 || response.status >= 500)
          unavailableUntil = now() + 60000;
        throw new Error(`Source officielle indisponible (${response.status}).`);
      }
      return parse(await response.text());
    }, options);
    pending.set(key, { promise: job, promote });
    job.then(
      () => pending.delete(key),
      () => pending.delete(key),
    );
    return job;
  }
  return {
    async entries() {
      await initialized;
      return [...texts.values()];
    },
    resetFailures() {
      failed.clear();
      searches.clear();
    },
    async resolve(card, {force = false, background = false, skip} = {}) {
      await initialized;
      const saved = texts.get(card.id);
      if (!force && saved && now() - saved.updatedAt < 7 * 86400000) return saved;
      if (!card.konami_id || (!force && (failed.get(card.id) || 0) > now())) return saved;
      try {
        const text = await scheduled(
          `card:${card.id}`,
          `${base}?ope=2&cid=${card.konami_id}&request_locale=fr`,
          async (html) => {
            const text = parseOfficial(html, card);
            texts.set(card.id, text);
            await atomicJson(file, { cards: [...texts.values()] });
            return text;
          },
          { background, skip },
        );
        // Undefined when a background lookup was dropped (search superseded).
        return text ?? saved;
      } catch {
        failed.set(card.id, now() + 5 * 60000);
        return saved;
      }
    },
    async search(query) {
      const key = normalize(query);
      const cached = searches.get(key);
      if (cached && cached.until > now()) {
        if (cached.error) throw new Error(cached.error);
        return cached.value;
      }
      try {
        const value = await scheduled(
          `search:${key}`,
          `${base}?ope=1&stype=1&rp=100&keyword=${encodeURIComponent(query)}&request_locale=fr`,
          parseOfficialSearch,
        );
        searches.set(key, { until: now() + 3600000, value });
        if (searches.size > 100) searches.delete(searches.keys().next().value);
        return value;
      } catch (e) {
        searches.set(key, {
          until: now() + 60000,
          value: [],
          error: e.message,
        });
        throw e;
      }
    },
  };
}
