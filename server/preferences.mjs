import { readFile } from "node:fs/promises";
import { atomicJson } from "./catalog-sources.mjs";

// Favourite and recently added cards, and banlist changes announced but not yet
// published by Konami. Kept on disk next to the decks rather than in the
// browser, whose storage depends on the port the launcher chose.
const ids = (limit) => (value) =>
  Array.isArray(value)
    ? [...new Set(value.filter((id) => Number.isSafeInteger(id) && id > 0 && id <= 0xffffffff))].slice(0, limit)
    : [];
// status: 0 forbidden, 1 limited, 2 semi-limited, 3 unlimited (released).
function anticipated(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .filter((c) => c && Number.isSafeInteger(c.konamiId) && c.konamiId > 0 && [0, 1, 2, 3].includes(c.status) && !seen.has(c.konamiId) && seen.add(c.konamiId))
    .slice(0, 300)
    .map((c) => ({ konamiId: c.konamiId, status: c.status, name: String(c.name || "").slice(0, 120) }));
}
const FIELDS = { favorites: ids(200), recent: ids(24), anticipated };

export function preferencesStore(file) {
  let queue = Promise.resolve();
  async function read() {
    let value = {};
    try {
      value = JSON.parse(await readFile(file, "utf8"));
    } catch {}
    return Object.fromEntries(Object.entries(FIELDS).map(([key, normalize]) => [key, normalize(value[key])]));
  }
  return {
    read,
    // Partial update: each given field replaces its whole list.
    update(patch) {
      const job = queue.then(async () => {
        const value = await read();
        for (const [key, normalize] of Object.entries(FIELDS))
          if (patch?.[key] !== undefined) value[key] = normalize(patch[key]);
        await atomicJson(file, value);
        return value;
      });
      queue = job.catch(() => {});
      return job;
    },
  };
}
