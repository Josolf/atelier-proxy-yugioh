import { readFile } from "node:fs/promises";
import { atomicJson } from "./catalog-sources.mjs";

// Favourite and recently added cards. Kept on disk next to the decks rather
// than in the browser, whose storage depends on the port the launcher chose.
const LIMITS = { favorites: 200, recent: 24 };
const ids = (value, limit) =>
  Array.isArray(value)
    ? [...new Set(value.filter((id) => Number.isSafeInteger(id) && id > 0 && id <= 0xffffffff))].slice(0, limit)
    : [];

export function preferencesStore(file) {
  let queue = Promise.resolve();
  async function read() {
    try {
      const value = JSON.parse(await readFile(file, "utf8"));
      return { favorites: ids(value.favorites, LIMITS.favorites), recent: ids(value.recent, LIMITS.recent) };
    } catch {
      return { favorites: [], recent: [] };
    }
  }
  return {
    read,
    // Partial update: { favorites } and/or { recent }, both full ordered lists.
    update(patch) {
      const job = queue.then(async () => {
        const value = await read();
        for (const key of Object.keys(LIMITS))
          if (patch?.[key] !== undefined) value[key] = ids(patch[key], LIMITS[key]);
        await atomicJson(file, value);
        return value;
      });
      queue = job.catch(() => {});
      return job;
    },
  };
}
