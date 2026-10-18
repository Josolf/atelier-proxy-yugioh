import { SECTIONS, sectionOf } from "./deck-transfer.mjs";
import { sectionTitle } from "./deck-sections.mjs";

// Copies in deck order, grouped by section. The artwork ID is a valid password
// for other deckbuilders and keeps the chosen illustration on re-import.
function passwords(entries, section) {
  return entries
    .filter((e) => sectionOf(e) === section)
    .flatMap((e) => Array(e.quantity).fill(e.artId ?? e.card.id));
}

// "3x Name" lines under section headings: "Coller une liste" reads it back,
// sections included.
export function deckToText(entries) {
  const blocks = [];
  for (const section of SECTIONS) {
    const lines = new Map();
    for (const e of entries.filter((e) => sectionOf(e) === section))
      lines.set(e.card.name, (lines.get(e.card.name) || 0) + e.quantity);
    if (!lines.size) continue;
    const total = [...lines.values()].reduce((n, q) => n + q, 0);
    blocks.push(
      [`${sectionTitle(section)} (${total})`, ...[...lines].map(([name, q]) => `${q}x ${name}`)].join("\n"),
    );
  }
  return blocks.join("\n\n");
}

export function deckToYdk(entries) {
  return [
    "#created by Atelier Proxy",
    "#main",
    ...passwords(entries, "main"),
    "#extra",
    ...passwords(entries, "extra"),
    "!side",
    ...passwords(entries, "side"),
    "",
  ].join("\n");
}

function base64Ids(ids) {
  const bytes = new Uint8Array(ids.length * 4);
  const view = new DataView(bytes.buffer);
  ids.forEach((id, i) => view.setUint32(i * 4, id, true));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}
export function deckToYdke(entries) {
  return `ydke://${SECTIONS.map((s) => base64Ids(passwords(entries, s))).join("!")}!`;
}
// Same link from raw password lists (decks found by the deck browser).
export function sectionsToYdke(sections) {
  return `ydke://${SECTIONS.map((s) => base64Ids(sections[s] || [])).join("!")}!`;
}
