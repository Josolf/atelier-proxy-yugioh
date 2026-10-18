import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  packDecks,
  unpackDecks,
  parseYdk,
  parseYdke,
  sectionOf,
  validateSections,
} from "../src/deck-transfer.mjs";
import {
  deckLink,
  parseDeckPage,
  importDeckLink,
} from "../server/deck-links.mjs";
import { resolveDeck } from "../server/deck-resolve.mjs";
import { deckLibrary } from "../server/library.mjs";
const card = {
  id: 123,
  name: "Dragon test",
  desc: "Un dragon de test.",
  type: "Normal Monster",
  frameType: "normal",
  race: "Dragon",
  card_images: [{ id: 123 }, { id: 124 }],
};
const entry = {
  key: "old",
  card,
  artId: 124,
  quantity: 3,
  section: "side",
  artSource: "original",
  crop: { zoom: 1.2, x: 40, y: 60 },
};
const deck = {
  name: "Partagé",
  entries: [entry],
  settings: { dpi: 1200, duplex: true, bleed: 0.5 },
};

test("Partage compact : plusieurs decks, données complètes et identifiants indépendants", async () => {
  const bytes = await packDecks([deck, { ...deck, name: "Deuxième" }]);
  assert.ok(bytes.length < 2000);
  const imported = await unpackDecks(bytes);
  assert.equal(imported.length, 2);
  assert.deepEqual(imported[0].settings, deck.settings);
  assert.deepEqual({ ...imported[0].entries[0], key: "old" }, entry);
  assert.notEqual(imported[0].entries[0].key, imported[1].entries[0].key);
  assert.notEqual(imported[0].entries[0].key, "old");
  assert.equal(entry.key, "old");
});
test("Images personnelles : une seule copie binaire dans le ZIP, restauration sans perte", async () => {
  const customArt = "data:image/png;base64,AQIDBA==";
  const d = { ...deck, entries: [{ ...entry, customArt }] };
  const bytes = await packDecks([d, d]);
  const zip = await JSZip.loadAsync(bytes);
  assert.equal(
    Object.keys(zip.files).filter((n) => n.endsWith(".png")).length,
    1,
  );
  assert.ok(
    !(await zip.file("decks.json").async("string")).includes(customArt),
  );
  assert.equal((await unpackDecks(bytes))[1].entries[0].customArt, customArt);
});
test("Partages invalides et chemins externes refusés", async () => {
  const make = async (data) =>
    new JSZip()
      .file("decks.json", JSON.stringify(data))
      .generateAsync({ type: "uint8array" });
  await assert.rejects(() => unpackDecks(Buffer.from("not a zip")));
  await assert.rejects(() => make({}).then(unpackDecks));
  for (const data of [
    { format: "atelier-proxy-decks", version: 2, decks: [deck] },
    {
      format: "atelier-proxy-decks",
      version: 1,
      decks: [{ entries: [{ customArtFile: "../../secret.png" }] }],
    },
    {
      format: "atelier-proxy-decks",
      version: 1,
      decks: [{ entries: [{ customArtFile: "images/1.png" }] }],
    },
  ])
    await assert.rejects(() => make(data).then(unpackDecks));
});
test("YDK et YDKe : exemplaires et trois sections, y compris vides", () => {
  const expected = {
    name: "Deck YDK",
    main: [123, 123],
    extra: [456],
    side: [123],
  };
  assert.deepEqual(
    parseYdk("#created by test\n#main\n123\n123\n#extra\n456\n!side\n123"),
    expected,
  );
  const b64 = (ids) => {
    const b = Buffer.alloc(ids.length * 4);
    ids.forEach((id, i) => b.writeUInt32LE(id, i * 4));
    return b.toString("base64");
  };
  assert.deepEqual(
    parseYdke(
      `ydke://${b64(expected.main)}!${b64(expected.extra)}!${b64(expected.side)}!`,
    ),
    { ...expected, name: "Deck YDKe" },
  );
  assert.deepEqual(parseYdk("#main\n123").side, []);
  assert.throws(() => parseYdk("#main\n123wrong"));
  assert.throws(() => parseYdk("123"));
  assert.throws(() => parseYdke("ydke://AQ==!!!"));
  assert.throws(() => validateSections({ main: [0], extra: [], side: [] }));
  assert.throws(() =>
    validateSections({ main: Array(181).fill(123), extra: [], side: [] }),
  );
  assert.equal(
    sectionOf({ card: { type: "Synchro Pendulum Effect Monster" } }),
    "extra",
  );
  assert.equal(
    sectionOf({ card: { type: "Link Monster" }, section: "side" }),
    "side",
  );
});
test("Liens : whitelist HTTPS stricte, pas de requête vers un hôte arbitraire", async () => {
  for (const u of [
    "http://localhost/deck/a-1",
    "https://127.0.0.1/deck/a-1",
    "https://ygoprodeck.com.evil.test/deck/a-1",
    "https://user@ygoprodeck.com/deck/a-1",
    "https://ygoprodeck.com:8443/deck/a-1",
    "https://ygoprodeck.com/other",
    "https://duelingnexus.com/editor/not-an-id",
  ])
    assert.throws(() => deckLink(u));
  assert.equal(
    deckLink("https://www.ygoprodeck.com/deck/abc-1/?tracking=yes").url,
    "https://ygoprodeck.com/deck/abc-1/",
  );
  let called = false;
  await assert.rejects(() =>
    importDeckLink("https://localhost/", () => {
      called = true;
    }),
  );
  assert.equal(called, false);
  await assert.rejects(
    () =>
      importDeckLink(
        "https://ygoprodeck.com/deck/test-1",
        async () => new Response("", { status: 403 }),
      ),
    /403/,
  );
});
test("Pages de sites : JSON lu sans exécution, données explicites des sections vides", () => {
  const d = { name: "Nexus", main: [123, 123], extra: [456], side: [] };
  assert.deepEqual(
    parseDeckPage(`<script>var Deck = ${JSON.stringify(d)};</script>`, "nexus"),
    d,
  );
  assert.throws(() =>
    parseDeckPage("<script>var Deck = {main:evil()};</script>", "nexus"),
  );
  assert.throws(() => parseDeckPage("<p>Private deck</p>", "nexus"), /privé/);
  assert.deepEqual(
    parseDeckPage(
      `<h1>YGO</h1><script>var maindeckjs = '[123,123]';var extradeckjs = '[456]';var sidedeckjs = '[]';</script>`,
      "ygoprodeck",
    ),
    { ...d, name: "YGO" },
  );
  assert.throws(
    () =>
      parseDeckPage(`<script>var maindeckjs = '[123]';</script>`, "ygoprodeck"),
    /incomplètes/,
  );
  const html =
    '<h1>HTML</h1><div id="main_deck"><h4>Main Deck (2 Card Deck)</h4><a class="ygodeckcard" href="/card/?search=123"></a><a class="ygodeckcard" href="/card/?search=123"></a></div><div id="extra_deck"></div><div id="side_deck"></div>';
  assert.deepEqual(parseDeckPage(html, "ygoprodeck"), {
    name: "HTML",
    main: [123, 123],
    extra: [],
    side: [],
  });
  assert.throws(
    () => parseDeckPage(html.replace("2 Card", "3 Card"), "ygoprodeck"),
    /incohérent/,
  );
  assert.throws(
    () =>
      parseDeckPage(
        html.replace('id="side_deck"', 'id="absent"'),
        "ygoprodeck",
      ),
    /section manque/,
  );
});
test("Résolution : art alternatif, français et Side indépendant du Main ; aucune carte oubliée", async () => {
  const catalog = {
    get: async () => [card],
    ids: async (ids) => {
      assert.deepEqual(ids, [123]);
      return { data: [card] };
    },
  };
  const d = await resolveDeck(
    { main: [124, 124, 123], extra: [], side: [124] },
    catalog,
  );
  assert.deepEqual(
    d.entries.map((e) => [e.card.name, e.artId, e.quantity, e.section]),
    [
      ["Dragon test", 124, 2, "main"],
      ["Dragon test", 123, 1, "main"],
      ["Dragon test", 124, 1, "side"],
    ],
  );
  await assert.rejects(
    () => resolveDeck({ main: [987], extra: [], side: [] }, catalog),
    /987.*Aucun deck/,
  );
  const beta = await resolveDeck(
    { main: [101402092, 101402092], extra: [], side: [] },
    { ...catalog, get: async () => [{ ...card, beta_id: 101402092 }] },
  );
  assert.deepEqual(
    beta.entries.map((e) => [e.card.id, e.artId, e.quantity]),
    [[123, 123, 2]],
  );
  await assert.rejects(
    () =>
      resolveDeck(
        { main: [123], extra: [], side: [] },
        { ...catalog, ids: async () => ({ data: [] }) },
      ),
    /indisponible/,
  );
});
test("Import multiple : nouveaux decks durables, validation globale sans écrasement", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "atelier-transfer-"));
  const lib = deckLibrary(directory);
  const original = await lib.write(null, deck);
  const imported = await lib.importMany([deck, deck]);
  assert.equal(new Set([original.id, ...imported.map((d) => d.id)]).size, 3);
  assert.equal((await deckLibrary(directory).list()).length, 3);
  assert.equal((await lib.read(imported[0].id)).entries[0].section, "side");
  await assert.rejects(() =>
    lib.importMany([deck, { ...deck, entries: [{ ...entry, quantity: 0 }] }]),
  );
  await assert.rejects(() =>
    lib.importMany([{ ...deck, entries: [{ ...entry, section: "bad" }] }]),
  );
  assert.equal((await lib.list()).length, 3);
  assert.equal((await lib.read(original.id)).revision, 1);
});

test("Master Duel Meta : liens Top Decks, numéros officiels par l’API cartes, aucune carte omise ; Duelingbook guidé vers son export", async () => {
  const { deckLink, parseMasterDuelMeta } = await import("../server/deck-links.mjs");
  assert.deepEqual(deckLink("https://www.masterduelmeta.com/top-decks/master-i/october-2026/elfnote/nico-_-nii/FqBDt"), { site: "mdm", path: "/master-i/october-2026/elfnote/nico-_-nii/FqBDt/" });
  assert.throws(() => deckLink("https://www.masterduelmeta.com/articles/news"), /non pris en charge/);
  assert.throws(() => deckLink("https://www.duelingbook.com/deck?id=1"), /Download Deck.*ydke/);
  const a = "a".repeat(24), b = "b".repeat(24), c = "c".repeat(24);
  const deck = { deckType: { name: "Elfnote" }, author: { username: "Nico" }, main: [{ card: { _id: a, name: "A" }, amount: 3 }], extra: [{ card: { _id: b, name: "B" }, amount: 1 }], side: [{ card: { _id: c, name: "C" }, amount: 2 }] };
  const lookup = async (ids) => ids.map((id, i) => ({ _id: id, konamiID: String(1000 + i) }));
  assert.deepEqual(await parseMasterDuelMeta(deck, lookup), { name: "Elfnote · Nico", main: [1000, 1000, 1000], extra: [1001], side: [1002, 1002] });
  await assert.rejects(() => parseMasterDuelMeta(deck, async (ids) => ids.slice(1).map((id) => ({ _id: id, konamiID: "5" }))), /A.*Aucun deck importé/);
  await assert.rejects(() => parseMasterDuelMeta({ ...deck, main: [{ card: { _id: a }, amount: 9 }] }, lookup), /Quantité/);
});
