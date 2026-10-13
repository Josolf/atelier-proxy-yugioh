import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
test("Bibliothèque : résolution 1200 et duplex conservés sur disque", async () => {
  const directory = await mkdtemp(
    path.join(os.tmpdir(), "atelier-duplex-test-"),
  );
  const library = deckLibrary(directory);
  const deck = await library.write(null, {
    name: "Duplex",
    entries: [],
    settings: { dpi: 1200, duplex: true, flip: "short", bleed: 0.5 },
  });
  const saved = await deckLibrary(directory).read(deck.id);
  assert.equal(saved.settings.dpi, 1200);
  assert.equal(saved.settings.duplex, true);
  assert.equal(saved.settings.flip, "short");
  assert.equal(saved.settings.bleed, 0.5);
});
import path from "node:path";
import { deckLibrary } from "../server/library.mjs";
import { defaultCrop, cardFields } from "../src/domain.mjs";
import { createPrintDocument } from "../src/print.mjs";
test("Le fond perdu est conservé avec le deck et les anciens réglages sont migrés", async () => {
  const directory = await mkdtemp(
    path.join(os.tmpdir(), "atelier-bleed-test-"),
  );
  const library = deckLibrary(directory);
  const legacy = await library.write(null, {
    name: "Ancien",
    entries: [],
    settings: { gap: 2 },
  });
  assert.equal(legacy.settings.bleed, 1);
  assert.equal(legacy.settings.gap, 3);
  for (const bleed of [0, 0.5, 1]) {
    const deck = await library.write(null, {
      name: "Test",
      entries: [],
      settings: { bleed },
    });
    assert.equal((await library.read(deck.id)).settings.bleed, bleed);
  }
});

test("Suppression durable, conflits et sauvegarde tardive sans recréation", async () => {
  const directory = await mkdtemp(
    path.join(os.tmpdir(), "atelier-delete-test-"),
  );
  const library = deckLibrary(directory);
  const a = await library.write(null, { name: "A", entries: [] });
  const b = await library.write(null, { name: "B", entries: [] });
  const updated = await library.write(
    a.id,
    { ...a, name: "Renommé" },
    a.revision,
  );
  await assert.rejects(() => library.remove(a.id, a.revision), { status: 409 });
  assert.equal((await library.read(a.id)).name, "Renommé");
  const deletion = library.remove(a.id, updated.revision);
  const staleSave = library.write(a.id, updated, updated.revision);
  await deletion;
  await assert.rejects(() => staleSave, { status: 404 });
  await assert.rejects(() => library.read(a.id), { status: 404 });
  assert.deepEqual(
    (await deckLibrary(directory).list()).map((d) => d.id),
    [b.id],
  );
  await library.remove(b.id, b.revision);
  assert.deepEqual(await library.list(), []);
  await assert.rejects(() => library.remove("../../nope", 1), { status: 404 });
});

test("Bibliothèque : decks indépendants, renommage durable et conflit non destructif", async () => {
  const directory = await mkdtemp(
    path.join(os.tmpdir(), "atelier-library-test-"),
  );
  const library = deckLibrary(directory);
  const a = await library.write(null, { name: "Deck A", entries: [] });
  const b = await library.write(null, { name: "Deck B", entries: [] });
  const renamed = await library.write(
    a.id,
    { ...a, name: "Deck renommé" },
    a.revision,
  );
  await assert.rejects(
    () => library.write(a.id, { ...a, name: "Ancienne fenêtre" }, a.revision),
    /autre fenêtre/,
  );
  assert.equal((await library.read(a.id)).name, "Deck renommé");
  assert.equal((await library.read(b.id)).name, "Deck B");
  assert.equal((await library.list()).length, 2);
  assert.equal(
    JSON.parse(await readFile(path.join(directory, `${a.id}.json`))).revision,
    renamed.revision,
  );
  await assert.rejects(() => library.read("../../nope"));
});
test("Pendule : source verticale alignée en haut, image personnelle centrée", () => {
  const entry = { card: { frameType: "effect_pendulum" } };
  assert.equal(defaultCrop(entry).y, 0);
  assert.equal(defaultCrop({ ...entry, customArt: "image" }).y, 50);
  assert.equal(defaultCrop({ card: { frameType: "effect" } }).y, 50);
  assert.equal(
    cardFields({
      frameType: "normal",
      name: "Dragon",
      desc: "Texte français",
      race: "Dragon",
    }).creator,
    "",
  );
});
test("Planche autonome : bouton, ouverture automatique et rejet du HTML injecté", () => {
  const entries = [{ key: "a", quantity: 1, card: { name: "Carte" } }];
  const html = createPrintDocument(
    entries,
    new Map([["a", { url: "data:image/png;base64,AAAA" }]]),
    { gap: 3, marks: true },
    true,
  );
  assert.match(html, /Choisir l’imprimante/);
  assert.match(html, /window.print\(\)/);
  assert.match(html, /@media print\{.print-tools\{display:none\}\}/);
  assert.throws(() =>
    createPrintDocument(
      entries,
      new Map([
        ["a", { url: 'data:image/png;base64,AAAA" onerror="alert(1)' }],
      ]),
      { gap: 3 },
      true,
    ),
  );
});
