import { createCatalog } from "../server/catalog.mjs";
import { cardFields } from "../src/domain.mjs";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
const catalog = createCatalog({ cache: path.resolve(".cache") });
await catalog.get();
const report = [];
for (const query of [
  "Kewl Tune",
  "Son Kewl",
  "Angetélité",
  "Angelechy",
  "Nemleria",
  "Vaalmonica",
]) {
  const result = await catalog.search(query);
  const errors = [];
  for (const card of result.data) {
    try {
      cardFields(card);
    } catch (e) {
      errors.push(`${card.id} ${card.name}: ${e.message}`);
    }
  }
  const item = {
    query,
    total: result.total,
    french: result.data.filter((c) => c.language === "fr").length,
    errors,
    warning: result.warning,
    cards: result.data.map((c) => ({
      id: c.id,
      name: c.name,
      name_en: c.name_en,
      source: c.textSource,
    })),
  };
  console.log(JSON.stringify(item));
  report.push(item);
  if (errors.length || !result.total) process.exitCode = 1;
}
await mkdir("tmp/qa", { recursive: true });
await writeFile(
  "tmp/qa/catalog-report.json",
  JSON.stringify({ status: catalog.status(), report }, null, 2),
);
console.log(catalog.status());
