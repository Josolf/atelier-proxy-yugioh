import { DatabaseSync } from "node:sqlite";
import { mkdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { compactCard } from "../src/domain.mjs";
import { communityText } from "./catalog-merge.mjs";

export const GENERAL_URL =
  "https://db.ygoprodeck.com/api/v7/cardinfo.php?misc=yes";
export const FRENCH_URL =
  "https://db.ygoprodeck.com/api/v7/cardinfo.php?language=fr";
export const COMMUNITY_URL =
  "https://raw.githubusercontent.com/Team13fr/IgnisMulti/master/Fran%C3%A7ais/cards.cdb";
export async function atomicJson(file, value) {
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(temp, JSON.stringify(value));
  await rename(temp, file);
}
async function apiCards(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok)
    throw new Error(`Source indisponible (${response.status}).`);
  const body = await response.json();
  if (
    !Array.isArray(body.data) ||
    body.data.length < 10000 ||
    new Set(body.data.map((c) => c.id)).size !== body.data.length
  )
    throw new Error(
      "Catalogue incomplet ou invalide : ancienne version conservée.",
    );
  return body.data.map(compactCard);
}
export function sourceLoader(cache) {
  return async (previous) => {
    await mkdir(cache, { recursive: true });
    const warnings = [];
    const english = await apiCards(GENERAL_URL);
    if (previous && english.length < previous.english.length * 0.95)
      throw new Error(
        "Baisse anormale du nombre de cartes : ancienne version conservée.",
      );
    const french = await apiCards(FRENCH_URL).catch((e) => {
      warnings.push(`Source YGOPRODeck FR : ${e.message}`);
      return previous?.french || [];
    });
    let community;
    try {
      const response = await fetch(COMMUNITY_URL, {
        signal: AbortSignal.timeout(60000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.subarray(0, 16).toString() !== "SQLite format 3\0")
        throw new Error("Base de traductions invalide.");
      const file = path.join(cache, "ignis-fr-catalog.cdb");
      const temp = `${file}.download`;
      await writeFile(temp, bytes);
      const db = new DatabaseSync(temp, { readOnly: true });
      try {
        const rows = db.prepare("SELECT id,name,desc FROM texts").all();
        if (rows.length < 10000)
          throw new Error("Base de traductions incomplète.");
        community = rows.flatMap((row) => {
          const text = communityText(row);
          return text ? [{ id: row.id, ...text }] : [];
        });
      } finally {
        db.close();
      }
      await rename(temp, file);
    } catch (e) {
      warnings.push(`Traductions communautaires : ${e.message}`);
      community = previous?.community || [];
    }
    return {
      version: 3,
      updatedAt: Date.now(),
      english,
      french,
      community,
      warnings,
    };
  };
}
