import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readdir, utimes, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { deckBackups, cacheCleanup } from "../server/maintenance.mjs";
import { idleShutdown, codeFingerprint } from "../server/lifecycle.mjs";
import { unpackDecks } from "../src/deck-transfer.mjs";

const DAY = 86400000;
const card = { id: 123, name: "Dragon test", type: "Normal Monster", frameType: "normal", desc: "Texte.", race: "Dragon", attribute: "LIGHT", level: 4, atk: 1000, def: 1000, card_images: [{ id: 123 }, { id: 124 }] };
const fakeLibrary = (decks) => ({
  list: async () => decks.map((d) => ({ id: d.id })),
  read: async (id) => decks.find((d) => d.id === id),
});
const deck = { id: "a", name: "Deck A", settings: {}, entries: [{ key: "k", card, quantity: 2, artId: 124, section: "main" }] };

test("Sauvegarde : une par jour au format partage, réimportable, 14 conservées", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "atelier-backup-"));
  let time = Date.parse("2026-10-01T12:00:00");
  const backups = deckBackups({ library: fakeLibrary([deck]), directory, now: () => time });
  assert.equal((await backups.run()).created, true);
  assert.equal((await backups.run()).created, false, "pas de doublon le même jour");
  const [first] = await backups.list();
  const decks = await unpackDecks(await readFile(path.join(directory, first.name)));
  assert.deepEqual(decks.map((d) => [d.name, d.entries[0].quantity, d.entries[0].artId]), [["Deck A", 2, 124]]);
  for (let i = 1; i < 20; i++) {
    time += DAY;
    await backups.run();
  }
  assert.equal((await backups.list()).length, 14);
  assert.equal((await deckBackups({ library: fakeLibrary([]), directory: path.join(directory, "vide") }).run()).created, false);
});

test("Cache : seules les images inutilisées par les decks et anciennes sont supprimées", async () => {
  const cache = await mkdtemp(path.join(os.tmpdir(), "atelier-cache-"));
  await mkdir(path.join(cache, "images"));
  await mkdir(path.join(cache, "artwork-sources"));
  const now = Date.now();
  const old = new Date(now - 120 * DAY);
  const files = { "art-124.jpg": old, "art-999.jpg": old, "art-555.jpg": new Date(now - 10 * DAY), "card-999.jpg": old };
  for (const [name, date] of Object.entries(files)) {
    const file = path.join(cache, "images", name);
    await writeFile(file, "x");
    await utimes(file, date, date);
  }
  const hd = "a".repeat(64), other = "b".repeat(64);
  const sources = path.join(cache, "artwork-sources");
  await writeFile(path.join(sources, "123.json"), JSON.stringify({ candidates: [{ id: hd }] }));
  await writeFile(path.join(sources, "777.json"), JSON.stringify({ candidates: [{ id: other }] }));
  for (const name of ["123.json", "777.json", `${hd}.image`, `${other}.image`]) {
    if (name.endsWith(".image")) await writeFile(path.join(sources, name), "x");
    await utimes(path.join(sources, name), old, old);
  }
  const result = await cacheCleanup({ library: fakeLibrary([deck]), cache }).run();
  assert.deepEqual((await readdir(path.join(cache, "images"))).sort(), ["art-124.jpg", "art-555.jpg"]);
  assert.deepEqual((await readdir(sources)).sort(), ["123.json", `${hd}.image`]);
  assert.equal(result.removed, 4);
});

test("Arrêt automatique : uniquement après plusieurs contrôles consécutifs sans activité", () => {
  let time = 0, stopped = false;
  const timers = [];
  const original = globalThis.setInterval;
  globalThis.setInterval = (fn) => (timers.push(fn), { unref() {} });
  try {
    const idle = idleShutdown({ timeout: 1000, checks: 3, now: () => time, exit: () => (stopped = true) });
    const tick = () => timers[0]();
    time = 2000; tick(); tick();
    idle.touch(); // a window polled after the PC woke up
    tick(); tick();
    assert.equal(stopped, false);
    time = 5000; tick(); tick(); tick();
    assert.equal(stopped, true);
  } finally {
    globalThis.setInterval = original;
  }
});

test("Empreinte du code : change quand un fichier du serveur change", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "atelier-build-"));
  for (const dir of ["server", "src", "dist"]) await mkdir(path.join(root, dir));
  await writeFile(path.join(root, "server", "index.mjs"), "a");
  await writeFile(path.join(root, "package.json"), "{}");
  const before = await codeFingerprint(root);
  assert.equal(await codeFingerprint(root), before);
  await writeFile(path.join(root, "server", "index.mjs"), "b");
  assert.notEqual(await codeFingerprint(root), before);
});
