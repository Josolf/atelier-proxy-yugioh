import { mkdir, readdir, readFile, rename, stat, unlink, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { packDecks } from "../src/deck-transfer.mjs";

const DAY = 86400000;
const localDay = (time) =>
  new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(time));

async function savedDecks(library) {
  const decks = [];
  for (const { id } of await library.list())
    try {
      decks.push(await library.read(id));
    } catch {
      /* A deck deleted meanwhile is simply absent from this snapshot. */
    }
  return decks;
}

// One backup per day in the Atelier share format: restoring is an ordinary
// "Importer un fichier" of the .atelier.zip, which never overwrites a deck.
export function deckBackups({ library, directory, keep = 14, now = Date.now }) {
  const pattern = /^sauvegarde-decks-(\d{4}-\d{2}-\d{2})\.atelier\.zip$/;
  async function list() {
    let names = [];
    try {
      names = await readdir(directory);
    } catch {}
    const backups = [];
    for (const name of names.filter((n) => pattern.test(n)).sort().reverse()) {
      const info = await stat(path.join(directory, name)).catch(() => null);
      if (info) backups.push({ name, date: name.match(pattern)[1], size: info.size, createdAt: info.mtime.toISOString() });
    }
    return backups;
  }
  async function run(force = false) {
    const name = `sauvegarde-decks-${localDay(now())}.atelier.zip`;
    const existing = await list();
    if (!force && existing.some((b) => b.name === name)) return { created: false, backups: existing };
    const decks = await savedDecks(library);
    if (!decks.length) return { created: false, backups: existing };
    await mkdir(directory, { recursive: true });
    const file = path.join(directory, name);
    const temp = `${file}.${crypto.randomUUID()}.tmp`;
    // A library may exceed one share file (100 decks): back up the most recent ones first.
    await writeFile(temp, await packDecks(decks.slice(0, 100)));
    await rename(temp, file);
    const backups = await list();
    for (const old of backups.slice(keep)) await unlink(path.join(directory, old.name)).catch(() => {});
    return { created: true, backups: backups.slice(0, keep) };
  }
  return { run, list, directory };
}

// Only files never used by a saved deck and unused for `maxAge` are removed;
// they are downloaded again on demand. Custom artwork lives inside deck files.
export function cacheCleanup({ library, cache, maxAge = 90 * DAY, now = Date.now }) {
  async function referenced() {
    const arts = new Set(),
      cards = new Set();
    for (const deck of await savedDecks(library))
      for (const entry of deck.entries) {
        arts.add(String(entry.artId));
        cards.add(String(entry.card.id));
      }
    return { arts, cards };
  }
  async function remove(file, keep) {
    if (keep) return 0;
    const info = await stat(file).catch(() => null);
    if (!info || now() - info.mtimeMs < maxAge) return 0;
    await unlink(file).catch(() => {});
    return info.size;
  }
  async function run() {
    const { arts, cards } = await referenced();
    let removed = 0,
      bytes = 0;
    const images = path.join(cache, "images");
    for (const name of await readdir(images).catch(() => [])) {
      const match = name.match(/^(?:art|card)-(\d+)\.jpg$/);
      if (!match) continue;
      const size = await remove(path.join(images, name), arts.has(match[1]));
      if (size) (removed++, (bytes += size));
    }
    // Higher-resolution alternatives belong to the card whose metadata lists them.
    const sources = path.join(cache, "artwork-sources");
    const kept = new Set();
    for (const name of await readdir(sources).catch(() => [])) {
      const match = name.match(/^(\d+)\.json$/);
      if (!match) continue;
      const file = path.join(sources, name);
      if (cards.has(match[1]))
        try {
          for (const c of JSON.parse(await readFile(file, "utf8")).candidates || []) kept.add(c.id);
        } catch {}
      const size = await remove(file, cards.has(match[1]));
      if (size) (removed++, (bytes += size));
    }
    for (const name of await readdir(sources).catch(() => [])) {
      const match = name.match(/^([a-f0-9]{64})\.image$/);
      if (!match) continue;
      const size = await remove(path.join(sources, name), kept.has(match[1]));
      if (size) (removed++, (bytes += size));
    }
    return { removed, bytes };
  }
  return { run };
}

// Cached files record their last use in their modification date (at most once a
// day), so the cleanup measures inactivity rather than download age.
const touched = new Map();
export async function markUsed(file, now = Date.now) {
  if (now() - (touched.get(file) || 0) < DAY) return;
  touched.set(file, now());
  const date = new Date(now());
  await utimes(file, date, date).catch(() => {});
}
