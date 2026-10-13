import { normalizeCardText } from './card-text.mjs';
import {printableEntries} from './export-selection.mjs';
export const CARD_WIDTH_MM = 59;
export const CARD_HEIGHT_MM = 86;
// Preview matched to 59 x 86 mm R1 dies; not a published Konami specification.
export const CARD_CORNER_RADIUS_MM = 1;
export const DEFAULT_BLEED_MM = 1;
export const CARD_BACK_KEY = "__atelier_tcg_back__";
export const CARD_BACK_URL = "/asset/card-back-tcg.png";
// Leave at least 1 mm of white gutter between adjacent bleed areas for marks.
export function normalizePrintSettings(settings = {}) {
  const bleed = [0, 0.5, 1].includes(settings.bleed)
    ? settings.bleed
    : DEFAULT_BLEED_MM;
  const gap = [2, 3, 4, 5, 6].includes(settings.gap) ? settings.gap : 3;
  return {
    gap: Math.max(gap, 2 * bleed + 1),
    bleed,
    bleedStyle: settings.bleedStyle === "black" ? "black" : "edge",
    trimHints: settings.trimHints !== false,
    marks: settings.marks !== false,
    stripLines: settings.stripLines === true,
    dpi: [350, 600, 1200].includes(settings.dpi) ? settings.dpi : 350,
    duplex: settings.duplex === true,
    flip: settings.flip === "short" ? "short" : "long",
    // Printer duplex registration, in mm on the back page as seen on the back.
    backOffsetX: backOffset(settings.backOffsetX),
    backOffsetY: backOffset(settings.backOffsetY),
    mark: normalizeMark(settings.mark),
  };
}
export const MAX_BACK_OFFSET_MM = 5;
function backOffset(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.max(-MAX_BACK_OFFSET_MM, Math.min(MAX_BACK_OFFSET_MM, n)) * 10) / 10;
}
// Edition mark printed where real cards show their set code. Empty means the
// automatic PROXY-FR / PROXY-EN according to the language of each card.
export const MAX_MARK_LENGTH = 16;
export function normalizeMark(value) {
  return typeof value === "string"
    ? value.replace(/[^\p{L}\p{N} ._\-/#*]/gu, "").trim().slice(0, MAX_MARK_LENGTH)
    : "";
}
// "1-3, 5" -> sheets 0, 1, 2 and 4. Empty means every sheet (null).
export function parseSheetRange(text, total) {
  const value = String(text ?? "").trim();
  if (!value) return null;
  const sheets = new Set();
  for (const part of value.split(/[,;]/).map((p) => p.trim()).filter(Boolean)) {
    const match = part.match(/^(\d+)(?:\s*[-–à]\s*(\d+))?$/);
    if (!match) throw new Error(`Planches invalides : « ${part} ». Exemple : 1-3, 5.`);
    const from = Number(match[1]),
      to = Number(match[2] ?? match[1]);
    if (from < 1 || to < from || to > total)
      throw new Error(`Choisissez des planches entre 1 et ${total}.`);
    for (let n = from; n <= to; n++) sheets.add(n - 1);
  }
  return sheets;
}
// All consumers share this imposition. Bleed never changes the trim rectangles.
// Short-edge duplex rotates the back 180 degrees so a cut card has the same
// head-to-head orientation as long-edge duplex (turning the card left/right).
export function printPages(entries, options = {}) {
  const settings = normalizePrintSettings(options);
  const copies = expandDeck(printableEntries(entries));
  const positions = layout(settings.gap);
  const pages = [];
  for (let sheet = 0; sheet < Math.ceil(copies.length / 9); sheet++) {
    const items = copies.slice(sheet * 9, sheet * 9 + 9).map((entry, i) => ({
      entry,
      rect: positions[i],
    }));
    pages.push({ sheet, side: "front", rotation: 0, items });
    if (settings.duplex)
      pages.push({
        sheet,
        side: "back",
        rotation: settings.flip === "short" ? 180 : 0,
        items: items.map(({ entry, rect }) => ({
          entry,
          rect: {
            ...rect,
            x: (settings.flip === "long" ? 210 - rect.x - rect.width : rect.x) + settings.backOffsetX,
            y: (settings.flip === "short" ? 297 - rect.y - rect.height : rect.y) + settings.backOffsetY,
          },
        })),
      });
  }
  return pages;
}
export function bleedRect(rect, bleed) {
  return {
    x: rect.x - bleed,
    y: rect.y - bleed,
    width: rect.width + 2 * bleed,
    height: rect.height + 2 * bleed,
  };
}
export const MAX_COPIES = 99;
// Eight exterior patches repeat a thin strip of the actual border. Source
// coordinates are fractions of the original image; the 59 x 86 centre is untouched.
export function edgeBleedPatches(r, bleed, rotation = 0) {
  if (!bleed) return [];
  const sx = [0.4 / 59, 0, 58.45 / 59],
    sw = [0.15 / 59, 1, 0.15 / 59];
  const sy = [0.4 / 86, 0, 85.45 / 86],
    sh = [0.15 / 86, 1, 0.15 / 86];
  const xs = [r.x - bleed, r.x, r.x + r.width],
    ws = [bleed, r.width, bleed];
  const ys = [r.y - bleed, r.y, r.y + r.height],
    hs = [bleed, r.height, bleed];
  const patches = [];
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 3; x++) {
      if (x === 1 && y === 1) continue;
      const d = { x: xs[x], y: ys[y], width: ws[x], height: hs[y] };
      const s = { x: sx[x], y: sy[y], width: sw[x], height: sh[y] };
      if (rotation) {
        d.x = 2 * r.x + r.width - d.x - d.width;
        d.y = 2 * r.y + r.height - d.y - d.height;
        s.x = 1 - s.x - s.width;
        s.y = 1 - s.y - s.height;
      }
      // Slight underlap hides antialias seams between adjacent SVG/PDF clips.
      // Outer bleed dimensions stay exact; the full-size card covers the centre.
      const right = Math.min(r.x + r.width + bleed, d.x + d.width + 0.04);
      const bottom = Math.min(r.y + r.height + bleed, d.y + d.height + 0.04);
      d.x = Math.max(r.x - bleed, d.x - 0.04);
      d.y = Math.max(r.y - bleed, d.y - 0.04);
      d.width = right - d.x;
      d.height = bottom - d.y;
      patches.push({ rect: d, source: s });
    }
  return patches;
}
// Tiny L marks at the exact trim corners, in the waste removed by a rounded die.
export function trimCornerHints(r) {
  return [
    [r.x, r.y, 1, 1],
    [r.x + r.width, r.y, -1, 1],
    [r.x, r.y + r.height, 1, -1],
    [r.x + r.width, r.y + r.height, -1, -1],
  ].flatMap(([x, y, dx, dy]) => [
    [x, y, x + dx * 0.7, y],
    [x, y, x, y + dy * 0.7],
  ]);
}
// Mid-gutter cuts preserve all bleed and equal margins around occupied rows.
export function stripCutLines(plan, options = {}) {
  const settings = normalizePrintSettings(options);
  if (!settings.stripLines || !plan) return [];
  const edges = new Set();
  for (const { rect } of plan.items) {
    edges.add(rect.y - settings.gap / 2);
    edges.add(rect.y + rect.height + settings.gap / 2);
  }
  return [...edges].sort((a, b) => a - b).map((y) => [5, y, 205, y]);
}
export const MAX_DECK_SIZE = 180;
export const normalize = (value) =>
  String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .replace(/[’']/g, " ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export function compactCard(c) {
  const keys = [
    "id",
    "name",
    "type",
    "frameType",
    "desc",
    "race",
    "atk",
    "def",
    "level",
    "attribute",
    "scale",
    "pend_desc",
    "monster_desc",
    "linkval",
    "linkmarkers",
    "typeline",
    "name_en",
    "archetype",
    "aliases",
    "konami_id",
    "beta_id",
    "language",
    "textSource",
    "textSourceUrl",
    "translationError",
    "ygoprodeck_url",
  ];
  return {
    ...Object.fromEntries(
      keys.filter((k) => c[k] != null).map((k) => [k, c[k]]),
    ),
    ...(c.misc_info?.[0]?.konami_id
      ? { konami_id: c.misc_info[0].konami_id }
      : {}),
    ...(c.misc_info?.[0]?.beta_id ? { beta_id: c.misc_info[0].beta_id } : {}),
    ...(c.misc_info?.[0]?.beta_name
      ? { aliases: [...(c.aliases || []), c.misc_info[0].beta_name] }
      : {}),
    card_images: (c.card_images || []).map((i) => ({ id: i.id })),
  };
}
export const typeTranslations = {
  Aqua: "Aqua",
  Beast: "Bête",
  "Beast-Warrior": "Bête-Guerrier",
  Cyberse: "Cyberse",
  Dinosaur: "Dinosaure",
  "Divine-Beast": "Bête Divine",
  Dragon: "Dragon",
  Fairy: "Elfe",
  Fiend: "Démon",
  Fish: "Poisson",
  Insect: "Insecte",
  Machine: "Machine",
  Plant: "Plante",
  Psychic: "Psychique",
  Pyro: "Pyro",
  Reptile: "Reptile",
  Rock: "Rocher",
  "Sea Serpent": "Serpent de Mer",
  Spellcaster: "Magicien",
  Thunder: "Tonnerre",
  Warrior: "Guerrier",
  "Winged Beast": "Bête Ailée",
  Wyrm: "Wyrm",
  Zombie: "Zombie",
  Illusion: "Illusion",
  Normal: "Normal",
  Effect: "Effet",
  Fusion: "Fusion",
  Ritual: "Rituel",
  Synchro: "Synchro",
  Xyz: "Xyz",
  Link: "Lien",
  Pendulum: "Pendule",
  Tuner: "Syntoniseur",
  Flip: "Flip",
  Gemini: "Gémeau",
  Spirit: "Spirit",
  Toon: "Toon",
  Union: "Union",
  Token: "Jeton",
};
export const translateType = (value) => typeTranslations[value] || value;
export const frameLabels = {
  normal: "Monstre Normal",
  effect: "Monstre à Effet",
  fusion: "Fusion",
  ritual: "Rituel",
  synchro: "Synchro",
  xyz: "Xyz",
  link: "Lien",
  spell: "Magie",
  trap: "Piège",
  token: "Jeton",
};
export const frameLabel = (card) =>
  `${frameLabels[card.frameType?.split("_")[0]] || card.type}${card.frameType?.includes("pendulum") ? " / Pendule" : ""}`;
export function looksEnglish(text) {
  return /\b(you can|you cannot|your opponent|once per turn|during your|if this card|when this card|this card cannot|neither player|all monsters you|each time|target 1|draw 1 card)\b/i.test(
    text || "",
  );
}
export function splitFrenchDatabaseText(text) {
  text = normalizeCardText(text);
  const sections = text.split(/-{5,}/).map((t) => t.trim());
  if (sections.length === 1) {
    if (looksEnglish(text)) throw new Error("Traduction absente");
    return { monster_desc: text.trim(), pend_desc: "" };
  }
  const p = sections.find((s) => /^\[\s*Monstre Pendule/i.test(s));
  const m = sections.find((s) => s !== p);
  if (!p || !m) throw new Error("Structure Pendule inconnue");
  const clean = (s) => s.replace(/^\[[^\]]+\]\s*/, "").trim();
  if (looksEnglish(clean(p)) || looksEnglish(clean(m)))
    throw new Error("Traduction absente");
  return { pend_desc: clean(p), monster_desc: clean(m) };
}
export function splitEffects(card) {
  card = {...card,desc:normalizeCardText(card.desc),
    ...(card.monster_desc != null ? {monster_desc:normalizeCardText(card.monster_desc)} : {}),
    ...(card.pend_desc != null ? {pend_desc:normalizeCardText(card.pend_desc)} : {})};
  if (!card.frameType?.includes("pendulum"))
    return { effect: card.desc || "", pendulumEffect: "" };
  if (card.monster_desc != null && card.pend_desc != null)
    return { effect: card.monster_desc, pendulumEffect: card.pend_desc };
  const match = (card.desc || "").match(
    /\[\s*(?:Pendulum Effect|Effet Pendule)\s*\]\s*([\s\S]*?)\s*(?:-{3,}\s*)?\[\s*(?:Monster Effect|Effet de Monstre|Effet Monstre)\s*\]\s*([\s\S]*)/i,
  );
  if (!match)
    throw new Error(
      `Les deux textes Pendule sont incomplets pour « ${card.name} ». Le rendu est bloqué pour éviter une carte incorrecte.`,
    );
  return { effect: match[2].trim(), pendulumEffect: match[1].trim() };
}
export const linkPositions = {
  "Top-Left": "1",
  Top: "2",
  "Top-Right": "3",
  Left: "4",
  Right: "6",
  "Bottom-Left": "7",
  Bottom: "8",
  "Bottom-Right": "9",
};
export function cardFields(card) {
  const english = card.language === 'en' && card.languageChoice === 'en';
  if (card.translationError) throw new Error(card.translationError);
  const frame = card.frameType?.split("_")[0];
  if (!Object.hasOwn(frameLabels, frame))
    throw new Error(`Format non pris en charge : ${card.type}.`);
  const isPendulum = card.frameType.includes("pendulum");
  const isMonster = !["spell", "trap"].includes(frame);
  if (isPendulum && card.scale == null)
    throw new Error(`Échelle Pendule manquante : ${card.name}.`);
  if (
    frame === "link" &&
    (!Array.isArray(card.linkmarkers) ||
      card.linkmarkers.length !== card.linkval ||
      card.linkmarkers.some((m) => !linkPositions[m]))
  )
    throw new Error(`Flèches Lien incomplètes : ${card.name}.`);
  const stat = (n) => (n == null || n < 0 ? "?" : String(n));
  const effects = splitEffects(card);
  if (!english && (looksEnglish(effects.effect) || looksEnglish(effects.pendulumEffect)))
    throw new Error(
      `Texte français incomplet pour « ${card.name} ». La composition est bloquée.`,
    );
  return {
    frame,
    format: "tcg",
    region: english ? "en" : "fr",
    name: card.name,
    ...effects,
    attribute: isMonster ? card.attribute || "NONE" : frame.toUpperCase(),
    star: frame === "link" ? 0 : card.level || 0,
    typeAbility: isMonster
      ? (card.typeline || [card.race])
          .filter((v) => v && v !== "Normal")
          .map(v => english ? v : translateType(v))
      : [english ? (frame === "spell" ? "Spell Card" : "Trap Card") : (frame === "spell" ? "Carte Magie" : "Carte Piège")],
    subFamily:
      isMonster || card.race === "Normal" ? "NO ICON" : card.race.toUpperCase(),
    atk: isMonster ? stat(card.atk) : "",
    def: isMonster && frame !== "link" ? stat(card.def) : "",
    isLink: frame === "link",
    linkRating: frame === "link" ? String(card.linkval) : "",
    linkMap: (card.linkmarkers || []).map((m) => linkPositions[m]),
    isPendulum,
    pendulumScaleBlue: String(card.scale ?? ""),
    pendulumScaleRed: String(card.scale ?? ""),
    password: String(card.id).padStart(8, "0"),
    setId: english ? "PROXY-EN" : "PROXY-FR",
    creator: "",
    isFirstEdition: false,
    sticker: "no-sticker",
    furiganaHelper: false,
  };
}
export function defaultCrop(entry) {
  // Pendulum API assets extend beneath the text boxes; their printed art
  // starts at the top, not at the centre of the full vertical illustration.
  return {
    zoom: 1,
    x: 50,
    y: !entry.customArt && entry.card.frameType?.includes("pendulum") ? 0 : 50,
  };
}
// Optional section headings ("Main Deck", "Extra Deck (15)", "#side", "!side")
// place the following lines in that section, as exported by "Exporter la liste".
const SECTION_HEADING = /^(?:[#!]\s*)?(main|extra|side)(?:\s*deck)?\s*(?:\(\s*\d+\s*\)|:)?\s*$/i;
export function parseDeckText(text) {
  let section;
  return text
    .split(/\n|\s+\/\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const heading = line.match(SECTION_HEADING);
      if (heading) {
        section = heading[1].toLowerCase();
        return [];
      }
      const match = line.match(
        /^(?:(\d+)\s*[x×]?\s+|(?:(\d+)\s*[x×]\s*))(.+)$/i,
      );
      const quantity = match ? Number(match[1] || match[2]) : 1;
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_COPIES)
        throw new Error(`Quantité invalide : « ${line} » (1 à ${MAX_COPIES}).`);
      return [{ name: match ? match[3].trim() : line, quantity, ...(section ? { section } : {}) }];
    });
}
export function layout(gap = 3) {
  if (!Number.isFinite(gap) || gap < 2 || gap > 6)
    throw new Error("L’espacement doit être compris entre 2 et 6 mm.");
  const width = 3 * CARD_WIDTH_MM + 2 * gap,
    height = 3 * CARD_HEIGHT_MM + 2 * gap;
  return Array.from({ length: 9 }, (_, i) => ({
    x: (210 - width) / 2 + (i % 3) * (CARD_WIDTH_MM + gap),
    y: (297 - height) / 2 + Math.floor(i / 3) * (CARD_HEIGHT_MM + gap),
    width: CARD_WIDTH_MM,
    height: CARD_HEIGHT_MM,
  }));
}
export function cutMarks(rect, bleed = 0) {
  const lines = [];
  for (const x of [rect.x, rect.x + rect.width])
    for (const y of [rect.y, rect.y + rect.height]) {
      const dx = x === rect.x ? -1 : 1,
        dy = y === rect.y ? -1 : 1;
      lines.push(
        [x + dx * (bleed + 0.25), y, x + dx * (bleed + 0.85), y],
        [x, y + dy * (bleed + 0.25), x, y + dy * (bleed + 0.85)],
      );
    }
  return lines;
}
export function expandDeck(entries) {
  const result = [];
  for (const entry of entries) {
    if(entry.disabled!=null && typeof entry.disabled!=='boolean')throw new Error('État de carte invalide.');
    if (
      !Number.isInteger(entry.quantity) ||
      entry.quantity < 1 ||
      entry.quantity > MAX_COPIES
    )
      throw new Error("Une quantité est invalide.");
    for (let i = 0; i < entry.quantity; i++) result.push(entry);
  }
  if (result.length > MAX_DECK_SIZE)
    throw new Error(`Maximum ${MAX_DECK_SIZE} cartes par export.`);
  return result;
}
