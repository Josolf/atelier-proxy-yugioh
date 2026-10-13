// Regenerate the supplemental French Pendulum texts from the EDOPro community database.
import { DatabaseSync } from "node:sqlite";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { splitFrenchDatabaseText } from "../src/domain.mjs";
await mkdir("data", { recursive: true });
await mkdir(".cache", { recursive: true });
const source =
  "https://raw.githubusercontent.com/Team13fr/IgnisMulti/master/Fran%C3%A7ais/cards.cdb";
let file = process.argv[2];
if (!file) {
  const response = await fetch(source, { signal: AbortSignal.timeout(60000) });
  if (!response.ok)
    throw new Error(`Téléchargement impossible (${response.status})`);
  file = ".cache/ignis-fr.cdb";
  await writeFile(file, Buffer.from(await response.arrayBuffer()));
}
const db = new DatabaseSync(file, { readOnly: true });
const rows = db
  .prepare(
    "SELECT t.id,t.name,t.desc FROM texts t JOIN datas d ON t.id=d.id WHERE (d.type & 16777216) != 0",
  )
  .all();
const cards = {};
const errors = [];
for (const row of rows) {
  try {
    cards[row.id] = { name: row.name, ...splitFrenchDatabaseText(row.desc) };
  } catch (e) {
    errors.push({ id: row.id, name: row.name, error: e.message });
  }
}
db.close();
await writeFile(
  "data/pendulum-fr.json",
  JSON.stringify(
    { source, updatedAt: new Date().toISOString(), cards },
    null,
    2,
  ),
);
console.log(
  `${Object.keys(cards).length} traductions Pendule françaises importées. ${errors.length} textes incomplets exclus.`,
);
if (errors.length) console.log(errors.slice(0, 10));
