import test from "node:test";
import assert from "node:assert/strict";
import { createCatalog } from "../server/catalog.mjs";
import {
  mergeCatalog,
  searchCards,
  communityText,
} from "../server/catalog-merge.mjs";
import { parseOfficial, parseOfficialSearch } from "../server/official-fr.mjs";
import { compactCard, cardFields } from "../src/domain.mjs";
import {normalizeCardText} from '../src/card-text.mjs';

const base = (id = 1) => ({
  id,
  name: `English ${id}`,
  desc: "You can draw 1 card.",
  frameType: "effect",
  type: "Effect Monster",
  race: "Fairy",
  atk: 0,
  def: 1500,
  level: 1,
  card_images: [{ id }],
});
const french = (id = 1) => ({
  id,
  name: `Carte française ${id}`,
  desc: "Piochez une carte.",
});
const snapshot = () => ({
  version: 3,
  updatedAt: 1000000,
  english: [base()],
  french: [french()],
  community: [],
  warnings: [],
});
const official = () => ({
  entries: async () => [],
  resetFailures() {},
  resolve: async () => undefined,
  search: async () => [],
});
const flush = () => new Promise((r) => setImmediate(r));
test('Autocomplete returns lightweight names without remote text lookups',async()=>{
  const provider=official();
  provider.search=provider.resolve=async()=>{throw Error('Unexpected remote lookup');};
  const catalog=createCatalog({cache:'.',now:()=>1000001,official:provider,wiki:{entries:async()=>[]},readSnapshot:async()=>snapshot()});
  const result=await catalog.autocomplete('carte fran');
  assert.equal(result.approximate,false);
  assert.deepEqual(result.data,[{id:1,name:'Carte française 1',name_en:'English 1'}]);
  assert.equal((await catalog.autocomplete('carte frncaise')).approximate,true);
});

test('Une fiche communautaire FR ne bloque pas la vérification officielle lors d’un import ordinaire', async()=>{
  const source=snapshot();
  source.french=[];
  source.community=[{...french(),name:'Nom communautaire',desc:'Matériaux Effet aplati.',textSource:'Team13fr / IgnisMulti'}];
  const provider=official();let calls=0;
  provider.resolve=async()=>{calls++;return {...french(),name:'Nom officiel',desc:'Matériaux\nEffet officiel.',textSource:'Konami FR',updatedAt:1000001};};
  const catalog=createCatalog({wiki:{resolve:async()=>undefined},cache:'.',now:()=>1000001,official:provider,readSnapshot:async()=>source});
  const card=(await catalog.ids([1])).data[0];
  assert.equal(card.name,'Nom officiel');
  assert.equal(cardFields(card).effect,'Matériaux\nEffet officiel.');
  await catalog.ids([1]);assert.equal(calls,1);
});
test('Source officielle indisponible : la fiche communautaire demeure intacte',async()=>{
  const source=snapshot();source.french=[];
  source.community=[{...french(),textSource:'Team13fr / IgnisMulti',desc:'Matériaux\nEffet français.'}];
  const catalog=createCatalog({wiki:{resolve:async()=>undefined},cache:'.',now:()=>1000001,official:official(),readSnapshot:async()=>source});
  const card=(await catalog.ids([1])).data[0];
  assert.equal(card.textSource,'Team13fr / IgnisMulti');
  assert.equal(card.desc,'Matériaux\nEffet français.');
});
test('Transport des textes : vrais et faux br, CRLF, effets Pendule et paragraphes conservés sans réécriture',()=>{
  for(const br of ['<br>','<BR />','&lt;br&gt;','&amp;lt;br /&amp;gt;','\r\n','\r','\u2028'])
    assert.equal(normalizeCardText('Matériaux '+br+' Effet.'),'Matériaux\nEffet.');
  assert.equal(normalizeCardText('Phrase. Une autre phrase.'),'Phrase. Une autre phrase.');
  assert.equal(normalizeCardText('A\n\n● B'),'A\n\n● B');
  const source=snapshot();source.french[0].desc='Matériaux&lt;br&gt;Effet.';
  assert.equal(mergeCatalog(source)[0].desc,'Matériaux\nEffet.');
  const pend={...base(),language:'fr',frameType:'effect_pendulum',scale:4,monster_desc:'Matériaux<br>Effet.',pend_desc:'Pendule&lt;br&gt;Suite.'};
  assert.equal(cardFields(pend).effect,'Matériaux\nEffet.');
  assert.equal(cardFields(pend).pendulumEffect,'Pendule\nSuite.');
});

test("Catalogue : texte français retrouvé quand YGOPRODeck change l'identifiant principal", () => {
  // Odd-Eyes Pendulum Dragon : 16178681 devenu 16178683, sources FR restées sur l'ancien.
  const source = snapshot();
  source.english = [{ ...base(16178683), card_images: [{ id: 16178683 }, { id: 16178681 }] }];
  source.french = [];
  source.community = [french(16178681)];
  const [card] = mergeCatalog(source, [], [{ ...french(16178681), name: "Wiki 16178681" }]);
  assert.equal(card.id, 16178683);
  assert.equal(card.language, "fr");
  assert.equal(card.name, "Wiki 16178681");
  assert.equal(card.translationError, undefined);
});
test("Recherche : réponse sans attendre les vérifications officielles lentes, poursuivies en arrière-plan", async () => {
  let release;
  const slow = { ...official(), resolve: () => new Promise((r) => (release = r)) };
  const source = snapshot();
  source.french = []; // carte sans texte FR connu : vérification officielle lancée
  const catalog = createCatalog({ cache: ".", now: () => 1000001, official: slow, wiki: { resolve: async () => undefined }, readSnapshot: async () => source, searchBudget: 50 });
  const started = Date.now();
  const result = await catalog.search("English 1", 0, {});
  assert.ok(Date.now() - started < 2000);
  assert.equal(typeof release, "function", "la vérification officielle doit être lancée");
  assert.equal(result.total, 1);
  assert.equal(result.data[0].name, "English 1");
  // Le texte trouvé ensuite met à jour le catalogue pour les recherches suivantes.
  release({ ...french(), textSource: "Konami FR" });
  await flush();
  assert.equal((await catalog.search("English 1", 0, {})).data[0].name, "Carte française 1");
});
test("Catalogue : union complète et recherche par nom FR/EN, archétype, alias et identifiant", () => {
  const source = snapshot();
  source.english.push({
    ...base(2),
    name: "Kewl Tune Test",
    archetype: "Kewl Tune",
    aliases: ["Ancien nom"],
  });
  source.community.push({ ...french(2), name: "Son Kewl Démonstration" });
  const cards = mergeCatalog(source);
  assert.equal(cards.length, 2);
  for (const query of [
    "SON KEWL demonstration",
    "Kewl Tune",
    "ancien nom",
    "2",
  ])
    assert.equal(searchCards(cards, query)[0].id, 2);
  assert.equal(cards[1].atk, 0);
  assert.deepEqual(cards[1].card_images, [{ id: 2 }]);
  assert.equal(cards[1].name_en, "Kewl Tune Test");
});
test("Catalogue : métadonnées conservées, y compris identifiant officiel et prépublication", () => {
  const card = compactCard({
    ...base(),
    archetype: "Test",
    misc_info: [
      { konami_id: 456, beta_id: 789, beta_name: "Avant publication" },
    ],
  });
  assert.equal(card.konami_id, 456);
  assert.equal(card.beta_id, 789);
  assert.deepEqual(card.aliases, ["Avant publication"]);
  assert.equal(card.archetype, "Test");
});
test("Catalogue : traductions Pendule complètes, jointure par identifiant et pas de texte anglais imprimé", () => {
  const source = snapshot();
  source.english = [
    {
      ...base(),
      frameType: "effect_pendulum",
      scale: 8,
      beta_id: 99,
      pend_desc: "You can draw 1 card.",
      monster_desc: "Once per turn: draw 1 card.",
    },
    base(2),
  ];
  source.french = [];
  source.community = [
    {
      id: 99,
      ...communityText({
        name: "Pendule test",
        desc: "[Monstre Pendule]\nAjoutez une carte.\n--------------------\n[Effet de Monstre]\nPiochez une carte.",
      }),
    },
  ];
  const cards = mergeCatalog(source);
  const fields = cardFields(cards[0]);
  assert.equal(fields.pendulumScaleBlue, "8");
  assert.equal(fields.pendulumEffect, "Ajoutez une carte.");
  assert.equal(fields.effect, "Piochez une carte.");
  assert.equal(fields.atk, "0");
  assert.throws(() => cardFields(cards[1]), /français non disponible/);
  assert.equal(cards[1].language, "en");
});
test("Catalogue : priorité officielle sans remplacement des statistiques par la traduction", () => {
  const cards = mergeCatalog(snapshot(), [
    {
      ...french(),
      name: "Nom officiel",
      atk: 999,
      updatedAt: 123,
      textSource: "Konami FR",
    },
  ]);
  assert.equal(cards[0].name, "Nom officiel");
  assert.equal(cards[0].atk, 0);
  assert.equal(cards[0].textUpdatedAt, 123);
});
test("Catalogue : actualisation après expiration sans redémarrage et lectures immédiatement disponibles", async () => {
  let time = 1000001,
    loads = 0,
    release;
  const catalog = createCatalog({wiki:{resolve:async()=>undefined},
    cache: ".",
    ttl: 1000,
    now: () => time,
    official: official(),
    readSnapshot: async () => snapshot(),
    saveSnapshot: async () => {},
    loadSources: async () => {
      loads++;
      await new Promise((r) => (release = r));
      const next = snapshot();
      next.english.push(base(2));
      return next;
    },
  });
  assert.equal((await catalog.get()).length, 1);
  assert.equal(loads, 0);
  time += 1000;
  assert.equal((await catalog.get()).length, 1);
  await flush();
  assert.equal(catalog.status().state, "refreshing");
  assert.equal(loads, 1);
  await catalog.get();
  assert.equal(loads, 1);
  release();
  await flush();
  assert.equal((await catalog.get()).length, 2);
  assert.equal(catalog.status().state, "ready");
});
test("Catalogue : panne réseau conserve le catalogue précédent, puis reprise après temporisation", async () => {
  let time = 2000000,
    loads = 0;
  const catalog = createCatalog({wiki:{resolve:async()=>undefined},
    cache: ".",
    ttl: 1000,
    now: () => time,
    official: official(),
    readSnapshot: async () => snapshot(),
    saveSnapshot: async () => {},
    loadSources: async () => {
      loads++;
      throw new Error("Hors ligne");
    },
  });
  await catalog.get();
  await flush();
  assert.equal(catalog.status().state, "offline");
  assert.equal(catalog.status().total, 1);
  await catalog.get();
  await catalog.get();
  assert.equal(loads, 1);
  time += 300001;
  await catalog.get();
  await flush();
  assert.equal(loads, 2);
});
test("Catalogue : démarrage hors ligne sans tempête de requêtes ; bouton manuel peut réessayer", async () => {
  let time = 1000000,
    loads = 0;
  const catalog = createCatalog({wiki:{resolve:async()=>undefined},
    cache: ".",
    now: () => time,
    official: official(),
    readSnapshot: async () => null,
    saveSnapshot: async () => {},
    loadSources: async () => {
      loads++;
      if (loads === 1) throw new Error("Réseau absent");
      return snapshot();
    },
  });
  await assert.rejects(catalog.get(), /Réseau absent/);
  await assert.rejects(catalog.get(), /Réseau absent/);
  assert.equal(loads, 1);
  time += 30001;
  await catalog.refresh(true);
  assert.equal(loads, 2);
  assert.equal(catalog.status().state, "ready");
});
test("Catalogue : échec d’écriture ou données invalides ne remplacent jamais le snapshot sain", async () => {
  for (const invalid of [true, false]) {
    const catalog = createCatalog({wiki:{resolve:async()=>undefined},
      cache: ".",
      official: official(),
      readSnapshot: async () => snapshot(),
      saveSnapshot: async () => {
        throw new Error("Disque plein");
      },
      loadSources: async () =>
        invalid
          ? { english: [] }
          : { ...snapshot(), english: [base(), base(2)] },
    });
    await catalog.refresh(true);
    assert.equal(catalog.status().total, 1);
    assert.equal(catalog.status().state, "offline");
  }
});
test("Catalogue : nom FR récent et archétype partiellement traduit complétés par recherche officielle", async () => {
  const source = snapshot();
  source.english.push({ ...base(2), konami_id: 12 });
  source.french[0].name = "Angetélité Test";
  const provider = official();
  provider.search = async () => [{ konami_id: 12, name: "Autre Angetélité" }];
  provider.resolve = async () => ({
    ...french(2),
    name: "Autre Angetélité",
    textSource: "Konami FR",
  });
  const catalog = createCatalog({wiki:{resolve:async()=>undefined},
    cache: ".",
    now: () => 1000001,
    official: provider,
    readSnapshot: async () => source,
  });
  const result = await catalog.search("Angetélité");
  assert.equal(result.total, 2);
  assert.equal(result.data[1].language, "fr");
  assert.equal(result.data[1].name, "Autre Angetélité");
});
test("Catalogue : une traduction officielle expirée est revérifiée à la consultation", async () => {
  const provider = official();
  let resolved = 0;
  provider.entries = async () => [
    { ...french(), textSource: "Konami FR", updatedAt: 1 },
  ];
  provider.resolve = async () => {
    resolved++;
    return {
      ...french(),
      name: "Texte révisé",
      textSource: "Konami FR",
      updatedAt: 700000001,
    };
  };
  const catalog = createCatalog({wiki:{resolve:async()=>undefined},
    cache: ".",
    now: () => 700000001,
    official: provider,
    readSnapshot: async () => ({ ...snapshot(), updatedAt: 700000000 }),
  });
  assert.equal((await catalog.ids([1])).data[0].name, "Texte révisé");
  await catalog.ids([1]);
  assert.equal(resolved, 1);
});
const html = `<meta property="og:image" content="https://example.com/card?cid=456"><div id="cardname"><h1>Nom français<span>English name</span></h1></div>
<div class="CardText"><div class="text_title">Texte de Carte</div><div class="item_box_text"><div class="text_linebreak">Piochez une carte.&lt;br&gt;Puis terminez.</div></div></div>
<div class="CardText pen"><div class="pen_effect"><div class="text_linebreak">Ajoutez une carte.</div></div><div class="pen_s"><div class="item_box_value">Échelle Pendule 8</div></div></div>`;
test("Source officielle : séparation du nom EN, retours à la ligne, effets Pendule et contrôle de l’identité", () => {
  const card = {
    ...base(),
    frameType: "effect_pendulum",
    scale: 8,
    konami_id: 456,
  };
  const text = parseOfficial(html, card);
  assert.equal(text.name, "Nom français");
  assert.equal(text.monster_desc, "Piochez une carte.\nPuis terminez.");
  assert.equal(text.pend_desc, "Ajoutez une carte.");
  assert.throws(
    () => parseOfficial(html, { ...card, konami_id: 987 }),
    /Identifiant/,
  );
  assert.throws(() => parseOfficial(html, { ...card, scale: 1 }), /Échelle/);
  assert.throws(
    () => parseOfficial(html.replace("Texte de Carte", "Card Text"), card),
    /absente/,
  );
});
test("Source officielle : correspondances de recherche exclusivement par identifiant Konami", () => {
  const result = parseOfficialSearch(
    '<p>Résultats de Recherche</p><div id="card_list"><div class="t_row"><span class="card_name">Carte Test</span><input class="link_value" value="/yugiohdb/card_search.action?ope=2&amp;cid=456"></div></div>',
  );
  assert.deepEqual(result, [{ konami_id: 456, name: "Carte Test" }]);
  assert.throws(
    () => parseOfficialSearch("<html>Maintenance</html>"),
    /indisponible/,
  );
});

test("Index : identifiant principal prioritaire, puis illustrations alternatives et numéros de prépublication", async () => {
  const { indexCards, searchCards } = await import("../server/catalog-merge.mjs");
  const a = { id: 16178683, name: "Dragon Pendule", card_images: [{ id: 16178683 }, { id: 16178681 }], beta_id: 100000001 };
  const b = { id: 16178681, name: "Autre", card_images: [{ id: 16178681 }] };
  assert.equal(indexCards([a]).get(16178681), a);
  assert.equal(indexCards([a]).get(100000001), a);
  assert.equal(indexCards([a, b]).get(16178681), b, "un identifiant principal n'est jamais masqué");
  assert.deepEqual(searchCards([a], "16178681").map((c) => c.id), [16178683]);
  assert.deepEqual(searchCards([a], "100000001").map((c) => c.id), [16178683]);
});

test("Filtres de recherche : catégorie, attribut et niveau/rang/lien ; filtres seuls listent le catalogue", async () => {
  const { normalizeFilters, matchesFilters } = await import("../server/catalog-merge.mjs");
  const monster = { frameType: "effect", attribute: "LIGHT", level: 4 };
  const xyz = { frameType: "xyz", attribute: "DARK", level: 4 };
  const link = { frameType: "link", attribute: "DARK", linkval: 2 };
  const spell = { frameType: "spell" };
  assert.deepEqual(normalizeFilters({ category: "bad", attribute: "<x>", level: "99" }), {});
  const f = normalizeFilters({ category: "extra", attribute: "DARK", level: "2" });
  assert.deepEqual([monster, xyz, link, spell].map((c) => matchesFilters(c, f)), [false, false, true, false]);
  assert.deepEqual([monster, xyz, link, spell].map((c) => matchesFilters(c, normalizeFilters({ category: "monster", level: "4" }))), [true, true, false, false]);
  assert.equal(matchesFilters(spell, normalizeFilters({ category: "spell" })), true);
});

test("Préférences : favoris et récents dédoublonnés, bornés et persistants", async () => {
  const { preferencesStore } = await import("../server/preferences.mjs");
  const { mkdtemp } = await import("node:fs/promises");
  const os = await import("node:os");
  const path = await import("node:path");
  const file = path.join(await mkdtemp(path.join(os.tmpdir(), "atelier-prefs-")), "preferences.json");
  const store = preferencesStore(file);
  assert.deepEqual(await store.read(), { favorites: [], recent: [], anticipated: [] });
  await store.update({ anticipated: [{ konamiId: 5, status: 0, name: "A" }, { konamiId: 5, status: 1 }, { konamiId: 6, status: 9 }] });
  assert.deepEqual((await store.read()).anticipated, [{ konamiId: 5, status: 0, name: "A" }]);
  await store.update({ favorites: [1, 1, 2, "x", -3] });
  await store.update({ recent: Array.from({ length: 40 }, (_, i) => i + 1) });
  const value = await preferencesStore(file).read();
  assert.deepEqual(value.favorites, [1, 2]);
  assert.equal(value.recent.length, 24);
});
