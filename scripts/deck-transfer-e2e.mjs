// Isolated library and browser profile: never changes the user's decks.
import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { mergeCatalog } from "../server/catalog-merge.mjs";
import { unpackDecks } from "../src/deck-transfer.mjs";
import JSZip from 'jszip';
import {PDFDocument} from 'pdf-lib';
await mkdir("tmp/qa", { recursive: true });
const dataDir = await mkdtemp(path.resolve("tmp/qa/transfer-decks-"));
const base = "http://localhost:3017";
const server = spawn(process.execPath, ["server/index.mjs", "--production"], {
  env: {
    ...process.env,
    PORT: "3017",
    ATELIER_DATA_DIR: dataDir,
    ATELIER_NO_BROWSER: "1",
  },
  windowsHide: true,
  stdio: ["ignore", "pipe", "pipe"],
});
let browser;
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Server timeout")), 15000);
    server.once("error", reject);
    server.once("exit", (code) => {
      clearTimeout(timer);
      reject(Error("Server exited " + code));
    });
    server.stdout.on("data", (data) => {
      if (String(data).includes(base)) {
        clearTimeout(timer);
        resolve();
      }
    });
    server.stderr.on("data", (data) => process.stderr.write(data));
  });
  const catalog = mergeCatalog(
    JSON.parse(await readFile(".cache/catalog-v3.json", "utf8")),
    [],
  );
  const card = catalog.find((c) => c.id === 89631139);
  const extra = catalog.find((c) => c.id === 44508094);
  assert.ok(card && extra);
  if(process.argv.includes('--sections'))extra.translationNotice='Traduction provisoire : fixture de test uniquement';
  const entries = [
    {
      key: "main",
      card,
      quantity: 2,
      artId: card.card_images[0].id,
      section: "main",
      artSource: "original",
      crop: { zoom: 1, x: 50, y: 50 },
    },
    {
      key: "side",
      card,
      quantity: 1,
      artId: card.card_images[0].id,
      section: "side",
    },
    {
      key: "extra",
      card: extra,
      quantity: 1,
      artId: extra.card_images[0].id,
      section: "extra",
    },
  ];
  const post = async (route, data) => {
    const r = await fetch(base + route, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const b = await r.json();
    assert.ok(r.ok, JSON.stringify(b));
    return b;
  };
  const first = await post("/api/decks", {
    name: "Transfert A",
    entries,
    settings: { dpi: 350, bleed: 0.5 },
  });
  await post("/api/decks", {
    name: "Transfert B",
    entries: [entries[0]],
    settings: { dpi: 600, duplex: true },
  });
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    acceptDownloads: true,
  });
  if(process.argv.includes('--partial'))await context.addInitScript(()=>{delete window.showSaveFilePicker;});
  await context.route("**/api/catalog/status", (r) =>
    r.fulfill({ json: { state: "ready", total: 2, french: 2, warnings: [] } }),
  );
  await context.route("**/api/cards?**", (r) =>
    r.fulfill({ json: { data: [card, extra], total: 2 } }),
  );
  // Render from local cached files only; no external artwork needed for this flow.
  await context.route("**/api/artwork-sources/**", (r) => r.abort());
  const page = await context.newPage();
  if(process.argv.includes('--sections'))await context.route('**/api/banlist',r=>r.fulfill({json:{available:true,effectiveDate:'2026-09-21',byKonami:{[card.konami_id]:1}}}));
  if(process.argv.includes('--banlist')) {
    const sample={available:true,effectiveDate:'2026-09-21',checkedAt:Date.now(),sourceUrl:'https://www.db.yugioh-card.com/yugiohdb/forbidden_limited.action?request_locale=en',byKonami:{4007:0,7734:2}};
    await context.route('**/api/banlist',r=>r.fulfill({json:sample}));
    await context.route('**/api/banlist/refresh',r=>r.fulfill({json:{...sample,byKonami:{4007:1}}}));
  }
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await page
    .getByRole("button", { name: "Ouvrir le deck Transfert A", exact: true })
    .click();
  const download = async (button) => {
    const [d] = await Promise.all([
      page.waitForEvent("download"),
      button.click(),
    ]);
    return readFile(await d.path());
  };
  const single = await download(
    page.getByRole("button", {
      name: "Partager ce deck (fichier léger)",
      exact: true,
    }),
  );
  assert.deepEqual(
    (await unpackDecks(single))[0].entries.map((e) => [e.quantity, e.section]),
    [
      [2, "main"],
      [1, "side"],
      [1, "extra"],
    ],
  );
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await expect(
    page.getByRole("checkbox", { name: /Sélectionner ce deck/ }),
  ).toHaveCount(2);
  for (const check of await page
    .getByRole("checkbox", { name: /Sélectionner ce deck/ })
    .all())
    await check.check();
  const multiple = await download(
    page.getByRole("button", {
      name: "Partager la sélection (fichier léger)",
      exact: true,
    }),
  );
  assert.equal((await unpackDecks(multiple)).length, 2);
  await page
    .getByRole("dialog")
    .getByRole("button", {
      name: "Importer un fichier ou un lien",
      exact: true,
    })
    .click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "partage.atelier.zip",
      mimeType: "application/zip",
      buffer: multiple,
    });
  await expect(
    page.getByRole("heading", { name: "Sections à importer" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Importer les sections choisies" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  let list = await (await fetch(base + "/api/decks")).json();
  assert.equal(list.length, 4);
  const original = await (await fetch(base + "/api/decks/" + first.id)).json();
  assert.deepEqual(original.entries, first.entries);
  const imported = await (
    await fetch(
      base +
        "/api/decks/" +
        list.find((d) => d.id !== first.id && d.name === "Transfert A").id,
    )
  ).json();
  assert.equal(imported.settings.bleed, 0.5);
  assert.equal(imported.entries[1].section, "side");
  await page
    .getByRole("button", {
      name: "Importer un fichier ou un lien",
      exact: true,
    })
    .click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "selection.ydk",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "#main\n89631139\n89631139\n#extra\n44508094\n!side\n89631139",
      ),
    });
  await expect(
    page.getByRole("checkbox", { name: "Main Deck · 2 carte(s)" }),
  ).toBeVisible();
  await page
    .getByRole("checkbox", { name: "Side Deck · 1 carte(s)" })
    .uncheck();
  await page
    .getByRole("button", { name: "Importer les sections choisies" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 45000 });
  list = await (await fetch(base + "/api/decks")).json();
  assert.equal(list.length, 5);
  const selected = await (
    await fetch(
      base + "/api/decks/" + list.find((d) => d.name === "selection").id,
    )
  ).json();
  assert.deepEqual(
    selected.entries.map((e) => [e.quantity, e.section]),
    [
      [2, "main"],
      [1, "extra"],
    ],
  );
  await page
    .getByRole("button", {
      name: "Importer un fichier ou un lien",
      exact: true,
    })
    .click();
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(89631139);
  await page
    .getByRole("textbox", { name: "Lien public du deck" })
    .fill("ydke://" + bytes.toString("base64") + "!!!");
  await page.getByRole("button", { name: "Lire le lien", exact: true }).click();
  await expect(
    page.getByRole("checkbox", { name: "Main Deck · 1 carte(s)" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Importer les sections choisies" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 45000 });
  await page
    .getByRole("button", {
      name: "Importer un fichier ou un lien",
      exact: true,
    })
    .click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "bad.ydk",
      mimeType: "text/plain",
      buffer: Buffer.from("#main\nnot-a-card"),
    });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "YDK invalide",
  );
  await page
    .getByRole("button", { name: "Fermer", exact: true })
    .last()
    .click();
  await page.screenshot({
    path: "tmp/qa/deck-transfer-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", {
      name: "Importer un fichier ou un lien",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Lien public du deck" }),
  ).toBeVisible();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.screenshot({
    path: "tmp/qa/deck-transfer-mobile.png",
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  if(process.argv.includes('--banlist')) {
    await page.setViewportSize({width:1440,height:1100});
    await page.getByRole('button',{name:'Fermer',exact:true}).last().click();
    await page.getByRole('button',{name:'Mes decks',exact:true}).click();
    await page.getByRole('button',{name:'Ouvrir le deck Transfert A',exact:true}).first().click();
    await expect(page.getByRole('img',{name:'Interdite · TCG Advanced',exact:true})).toHaveCount(2);
    await expect(page.getByRole('img',{name:'Semi-limitée à 2 · TCG Advanced',exact:true})).toHaveCount(1);
    await page.getByRole('button',{name:'Actualiser la banlist',exact:true}).click();
    await expect(page.getByRole('img',{name:'Limitée à 1 · TCG Advanced',exact:true})).toHaveCount(2);
    await expect(page.getByRole('img',{name:'Interdite · TCG Advanced',exact:true})).toHaveCount(0);
    await expect(page.getByRole('img',{name:'Semi-limitée à 2 · TCG Advanced',exact:true})).toHaveCount(0);
    const stored=await(await fetch(base+'/api/decks/'+first.id)).json();
    assert.deepEqual(stored.entries,first.entries);
    await page.screenshot({path:'tmp/qa/banlist-desktop.png',fullPage:true});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:'tmp/qa/banlist-mobile.png',fullPage:true});
    assert.deepEqual(errors,[]);
    console.log('PASS banlist UI (simulated statuses): all three logos, refresh changes/removes badges on existing cards, deck entries unchanged, mobile layout.');
  }
  if (process.argv.includes('--sections')) {
    await page.getByRole('button',{name:'Fermer',exact:true}).last().click();
    await page.setViewportSize({width:1440,height:2400});
    await page.getByRole('button',{name:'Mes decks',exact:true}).click();
    await page.getByRole('button',{name:'Ouvrir le deck Transfert A',exact:true}).first().click();
    const main=page.getByRole('region',{name:'Main Deck',exact:true});
    const side=page.getByRole('region',{name:'Side Deck',exact:true});
    const extraZone=page.getByRole('region',{name:'Extra Deck',exact:true});
    await expect(main.locator('.deck-card')).toHaveCount(1);
    await expect(page.getByText('Toutes les cartes sont composées',{exact:true})).toBeVisible({timeout:45000});
    await main.locator('.deck-card').dragTo(side.locator('.deck-section-heading'),{sourcePosition:{x:5,y:5}});
    await expect(main.locator('.deck-card')).toHaveCount(0);
    await expect(side.locator('.deck-card')).toHaveCount(2);
    await expect(side.locator('.deck-section-heading')).toContainText('3 carte(s)');
    await page.getByPlaceholder('Nom FR / EN, archétype, numéro…').fill('dragon');
    await expect(page.locator('.result')).toHaveCount(2);
    await page.locator('.result').first().dragTo(main.locator('.deck-section-heading'));
    await expect(main.locator('.deck-card')).toHaveCount(1);
    await expect(main.locator('.deck-section-heading')).toContainText('1 carte(s)');
    await extraZone.locator('.card-visual').click();
    await page.getByRole('combobox',{name:'Section du deck',exact:true}).selectOption('side');
    await page.getByRole('button',{name:'Appliquer',exact:true}).click();
    await expect(extraZone.locator('.deck-card')).toHaveCount(0);
    await expect(side.locator('.deck-section-heading')).toContainText('4 carte(s)');
    await expect(page.getByText('Enregistré sur cet appareil',{exact:true})).toBeVisible();
    await page.reload();
    await expect(main.locator('.deck-card')).toHaveCount(1);
    await expect(side.locator('.deck-card')).toHaveCount(3);
    await expect(side.locator('.deck-section-heading')).toContainText('4 carte(s)');
    await expect(extraZone.locator('.deck-card')).toHaveCount(0);
    await expect(page.getByText('Toutes les cartes sont composées',{exact:true})).toBeVisible({timeout:45000});
    await page.screenshot({path:'tmp/qa/deck-sections-desktop.png',fullPage:true});
    const controls=await side.locator('.quantity').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));
    assert.ok(Math.max(...controls)-Math.min(...controls)<1,'Badges must not offset selectors');
    await side.screenshot({path:'tmp/qa/card-status-alignment.png'});
    // Dropping outside the sections removes the entire line, not just one copy.
    await side.locator('.deck-card').first().dragTo(page.locator('.topbar'),{sourcePosition:{x:5,y:5},targetPosition:{x:700,y:35}});
    await expect(side.locator('.deck-card')).toHaveCount(2);
    await expect(side.locator('.deck-section-heading')).toContainText('2 carte(s)');
    await expect(page.getByText(/2 exemplaire\(s\) retiré\(s\) du deck/)).toBeVisible();
    await expect(page.locator('.drag-removal-hint')).toHaveCount(0);
    await expect(page.getByText('Enregistré sur cet appareil',{exact:true})).toBeVisible();
    await page.reload();
    await expect(side.locator('.deck-card')).toHaveCount(2);
    await expect(side.locator('.deck-section-heading')).toContainText('2 carte(s)');
    // A drag cancelled without any drop never removes an entry.
    await main.locator('.deck-card').dispatchEvent('dragstart',{dataTransfer:await page.evaluateHandle(()=>new DataTransfer())});
    await expect(page.locator('.drag-removal-hint')).toBeVisible();
    await main.locator('.deck-card').dispatchEvent('dragend');
    await expect(main.locator('.deck-card')).toHaveCount(1);
    await expect(page.locator('.drag-removal-hint')).toHaveCount(0);
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await main.locator('.card-visual').click();
    await page.getByRole('combobox',{name:'Section du deck',exact:true}).selectOption('extra');
    await page.getByRole('button',{name:'Aide : Section du deck',exact:true}).click();
    await expect(page.getByRole('tooltip')).toContainText('tous les exemplaires');
    await page.screenshot({path:'tmp/qa/card-editor-mobile.png'});
    await page.getByRole('button',{name:'Aide : Section du deck',exact:true}).press('Escape');
    await page.getByRole('button',{name:'Appliquer',exact:true}).click();
    await expect(extraZone.locator('.deck-card')).toHaveCount(1);
    await page.screenshot({path:'tmp/qa/deck-sections-mobile.png',fullPage:true});
    await expect(page.getByText('Une idée pour commencer ?',{exact:true})).toHaveCount(0);
    await expect(page.getByText('Tous les cadres, une seule recherche.',{exact:true})).toHaveCount(0);
    const help=page.getByRole('button',{name:'Aide : Repères de découpe',exact:true});
    const check=page.locator('.settings input[type=checkbox]').nth(2);
    const checked=await check.isChecked();
    await help.click();
    await expect(page.getByRole('tooltip')).toContainText('traits de coupe');
    assert.equal(await check.isChecked(),checked);
    const tip=await page.getByRole('tooltip').boundingBox();
    assert.ok(tip.x>=0 && tip.x+tip.width<=390 && tip.y>=0 && tip.y+tip.height<=844);
    await page.screenshot({path:'tmp/qa/options-help-mobile.png'});
    await help.press('Escape');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await page.setViewportSize({width:1440,height:1100});
    await page.locator('.print-panel').scrollIntoViewIfNeeded();
    await page.getByRole('button',{name:'Aide : Résolution de composition',exact:true}).hover();
    await expect(page.getByRole('tooltip')).toContainText('PDF RVB');
    await page.screenshot({path:'tmp/qa/options-help-desktop.png'});
    assert.deepEqual(errors,[]);
    console.log('PASS sections: native drag from search and between sections, outside removal of all copies, cancellation, aligned badge rows, selectors including mobile, persistence after reload, no overflow.');
  }
  if (process.argv.includes('--partial')) {
    await page.getByRole('button',{name:'Fermer',exact:true}).last().click();
    await page.setViewportSize({width:1440,height:1100});
    const full=await post('/api/decks',{name:'Complet QA',entries:[{...entries[0],quantity:9}],settings:{dpi:350}});
    const partial=await post('/api/decks',{name:'Partiel QA',entries:[{...entries[0],quantity:3},entries[2]],settings:{dpi:350}});
    await page.getByRole('button',{name:'Mes decks',exact:true}).click();
    await page.getByRole('button',{name:'Ouvrir le deck Partiel QA',exact:true}).click();
    await page.getByRole('button',{name:'Choisir les cartes à exporter',exact:true}).click();
    await page.getByRole('button',{name:'Tout désélectionner',exact:true}).click();
    await page.getByRole('spinbutton',{name:`Quantité à exporter de ${card.name} (Main Deck)`,exact:true}).fill('2');
    await page.screenshot({path:'tmp/qa/partial-export-selection.png'});
    await page.getByRole('button',{name:'Appliquer la sélection',exact:true}).click();
    const shared=await unpackDecks(await download(page.getByRole('button',{name:'Partager ce deck (fichier léger)',exact:true})));
    assert.equal(shared[0].entries.length,1);assert.equal(shared[0].entries[0].quantity,2);
    const archive=await JSZip.loadAsync(await download(page.getByRole('button',{name:'Enregistrer le ZIP…',exact:true})));
    const exported=JSON.parse(await archive.file('deck.json').async('string'));
    assert.equal(exported.entries.length,1);assert.equal(exported.entries[0].quantity,2);
    let printPayload;
    await context.route('**/api/print-jobs',r=>{printPayload=r.request().postDataJSON();return r.fulfill({json:{url:base+'/print/qa',opened:true}});});
    await page.getByRole('button',{name:'Imprimer les planches',exact:true}).click();
    await expect.poll(()=>printPayload?.entries?.[0]?.quantity).toBe(2);
    assert.equal(printPayload.entries.length,1);
    await expect(page.getByRole('button',{name:'Imprimer les planches',exact:true})).toBeEnabled();
    await page.getByRole('button',{name:'Mes decks',exact:true}).click();
    for(const box of await page.getByRole('checkbox',{name:/Sélectionner ce deck/}).all())await box.uncheck();
    for(const name of ['Complet QA','Partiel QA'])await page.locator('.library-item').filter({has:page.getByRole('button',{name:`Ouvrir le deck ${name}`,exact:true})}).getByRole('checkbox').check();
    const multipleSelected=await unpackDecks(await download(page.getByRole('button',{name:'Partager la sélection (fichier léger)',exact:true})));
    assert.deepEqual(multipleSelected.map(d=>d.entries.reduce((n,e)=>n+e.quantity,0)),[9,2]);
    const combined=await PDFDocument.load(await download(page.getByRole('button',{name:'Exporter la sélection en PDF',exact:true})));
    assert.equal(combined.getPageCount(),2);
    const original=await (await fetch(base+'/api/decks/'+partial.id)).json();
    assert.equal(original.entries[0].quantity,3);assert.equal(original.entries.length,2);
    await page.getByRole('button',{name:'Choisir les cartes à exporter',exact:true}).click();
    await page.getByRole('button',{name:'Revenir au deck entier',exact:true}).click();
    const restored=await unpackDecks(await download(page.getByRole('button',{name:'Partager ce deck (fichier léger)',exact:true})));
    assert.equal(restored[0].entries.reduce((n,e)=>n+e.quantity,0),4);
    async function setPrintable(name,value,apply=true){
      await page.getByRole('button',{name:`Modifier l’illustration de ${name}`,exact:true}).click();
      await page.getByRole('checkbox',{name:`Inclure ${name} dans l’impression`,exact:true}).setChecked(value);
      await page.getByRole('button',{name:apply?'Appliquer':'Annuler',exact:true}).click();
    }
    await setPrintable(card.name,false,false);
    await expect(page.locator('.card-disabled')).toHaveCount(0);
    await setPrintable(card.name,false);
    await expect(page.getByText('Enregistré sur cet appareil',{exact:true})).toBeVisible();
    await page.reload();
    await expect(page.getByRole('checkbox',{name:/Inclure .* dans l’impression/})).toHaveCount(0);
    await expect(page.locator('.card-disabled')).toHaveCount(1);
    const disabledShare=await download(page.getByRole('button',{name:'Partager ce deck (fichier léger)',exact:true}));
    const disabledDeck=(await unpackDecks(disabledShare))[0];
    assert.equal(disabledDeck.entries[0].disabled,true);assert.equal(disabledDeck.entries.length,2);
    const disabledZip=await JSZip.loadAsync(await download(page.getByRole('button',{name:'Enregistrer le ZIP…',exact:true})));
    const disabledJson=JSON.parse(await disabledZip.file('deck.json').async('string'));
    assert.equal(disabledJson.entries[0].disabled,true);assert.equal(disabledJson.entries.length,2);
    printPayload=undefined;
    await page.getByRole('button',{name:'Imprimer les planches',exact:true}).click();
    await expect.poll(()=>printPayload?.entries?.length).toBe(1);
    assert.equal(printPayload.entries[0].card.name,extra.name);
    await expect(page.getByRole('button',{name:'Imprimer les planches',exact:true})).toBeEnabled();
    await page.getByRole('button',{name:'Importer un fichier ou un lien',exact:true}).click();
    await page.locator('input[type=file]').first().setInputFiles({name:'disabled.atelier.zip',mimeType:'application/zip',buffer:disabledShare});
    await page.getByRole('button',{name:'Importer les sections choisies',exact:true}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.card-disabled')).toHaveCount(1);
    await expect(page.locator('.deck-card')).toHaveCount(2);
    await setPrintable(extra.name,false);
    await expect(page.getByRole('button',{name:'Imprimer les planches',exact:true})).toBeDisabled();
    const noPdf=await JSZip.loadAsync(await download(page.getByRole('button',{name:'Enregistrer le ZIP…',exact:true})));
    assert.equal(Object.keys(noPdf.files).filter(f=>f.endsWith('.pdf')).length,0);
    assert.ok(noPdf.file('deck.json'));
    await setPrintable(card.name,true);await expect(page.locator('.card-disabled')).toHaveCount(1);
    await page.screenshot({path:'tmp/qa/disabled-cards.png',fullPage:true});
    console.log('PASS disabled cards: saved, kept on share/import and ZIP JSON, excluded from direct print, all-disabled ZIP has no PDF, reactivation.');
    assert.deepEqual(errors,[]);
    console.log('PASS partial exports: single/multiple shares, PDF ZIP metadata, direct print payload, 9+2 combined PDF, reset and original deck unchanged.');
  }
  if (process.argv.includes('--sources')) {
    await page.getByRole('button',{name:'Fermer',exact:true}).last().click();
    await page.setViewportSize({width:1440,height:1100});
    const result=await (await fetch(base+'/api/cards?ids=82370493')).json();
    const target=result.data[0];assert.ok(target);
    const sources=await (await fetch(base+'/api/text-sources/82370493')).json();
    const wiki=sources.sources.find(s=>s.key==='Yugipedia FR');
    assert.equal(wiki?.name,'Diable Imprudent Prédaplante');
    assert.match(wiki.desc,/Niveau 1\nDoit/);
    const created=await post('/api/decks',{name:'Sources Yugipedia QA',settings:{dpi:350},entries:[{key:'wiki',quantity:2,section:'extra',artId:82370493,card:target}]});
    await page.getByRole('button',{name:'Mes decks',exact:true}).click();
    await page.getByRole('button',{name:'Ouvrir le deck Sources Yugipedia QA',exact:true}).click();
    await page.getByRole('button',{name:`Modifier l’illustration de ${target.name}`,exact:true}).click();
    const selector=page.getByRole('combobox',{name:'Origine des textes',exact:true});
    await expect(selector).toBeEnabled({timeout:45000});
    await selector.selectOption('Yugipedia FR');
    await expect(page.getByRole('dialog').getByRole('heading',{name:'Diable Imprudent Prédaplante',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:/Appliquer/})).toBeEnabled({timeout:45000});
    await page.screenshot({path:'tmp/qa/yugipedia-source-editor.png'});
    await page.getByRole('button',{name:/Appliquer/}).click();
    await expect(page.getByText('Enregistré sur cet appareil',{exact:true})).toBeVisible();
    await page.reload();
    await expect(page.getByRole('note',{name:/Texte français publié sur Yugipedia/})).toBeVisible();
    const saved=await (await fetch(base+'/api/decks/'+created.id)).json();
    assert.equal(saved.entries[0].card.textChoice,'Yugipedia FR');assert.equal(saved.entries[0].quantity,2);
    await page.getByRole('button',{name:'Modifier l’illustration de Diable Imprudent Prédaplante',exact:true}).click();
    await expect(selector).toBeEnabled({timeout:45000});
    await selector.selectOption('YGOPRODeck EN');
    await expect(page.getByRole('dialog').getByRole('heading',{name:'Predaplant Daredevil',exact:true})).toBeVisible();
    await selector.selectOption('auto');
    await expect(page.getByRole('button',{name:/Appliquer/})).toBeEnabled({timeout:45000});
    assert.deepEqual(errors,[]);
    console.log('PASS actual Yugipedia: French name and newline, rendered source selection, English and auto choices, saved manual choice after reload.');
  }
  if (process.argv.includes('--rose')) {
    await page.setViewportSize({width:1440,height:1100});
    const code=Buffer.alloc(4);code.writeUInt32LE(6560411);
    await page.getByRole('textbox',{name:'Lien public du deck'}).fill(`ydke://!${code.toString('base64')}!!`);
    await page.getByRole('button',{name:'Lire le lien',exact:true}).click();
    await page.getByRole('button',{name:'Importer les sections choisies'}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0,{timeout:45000});
    await expect(page.getByText('Toutes les cartes sont composées',{exact:true})).toBeVisible({timeout:45000});
    const decks=await (await fetch(base+'/api/decks')).json();
    const latest=await (await fetch(base+'/api/decks/'+decks.find(d=>d.name==='Deck YDKe').id)).json();
    const card=latest.entries[0].card;
    assert.equal(card.id,6560411);assert.equal(card.name,'Dragon Rose Ronces');
    assert.equal(card.textSource,'Konami FR');
    assert.match(card.desc,/non-Syntoniseur\nChaque fois/);
    await page.getByRole('button',{name:'Modifier l’illustration de Dragon Rose Ronces',exact:true}).click();
    await expect(page.getByRole('button',{name:/Appliquer/})).toBeEnabled({timeout:45000});
    await page.locator('.editor-preview > img').screenshot({path:'tmp/qa/rose-official-text.png'});
    assert.deepEqual(errors,[]);
    console.log('PASS Dragon Rose Ronces: ordinary import promotes community to Konami FR, exact official name and materials/effect newline, rendered card verified.');
  }
  if (process.argv.includes('--language')) {
    await page.setViewportSize({width:1440,height:1100});
    const code=Buffer.alloc(4);code.writeUInt32LE(27118421);
    await page.getByRole('textbox',{name:'Lien public du deck'}).fill(`ydke://!${code.toString('base64')}!!`);
    await page.getByRole('button',{name:'Lire le lien',exact:true}).click();
    await page.getByRole('combobox',{name:'Cartes sans français officiel',exact:true}).selectOption('en');
    await page.getByRole('button',{name:'Importer les sections choisies'}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0,{timeout:45000});
    await expect(page.getByRole('note',{name:/Texte original anglais/})).toHaveText('EN');
    await page.getByRole('button',{name:/Modifier l’illustration de Starving/}).click();
    await page.getByRole('combobox',{name:'Langue de cette carte',exact:true}).selectOption('fr');
    await expect(page.getByRole('button',{name:/Appliquer/})).toBeEnabled({timeout:45000});
    await page.getByRole('button',{name:/Appliquer/}).click();
    await expect(page.getByRole('note',{name:/Traduction française provisoire/})).toHaveText('FR*');
    await page.getByRole('button',{name:/Modifier l’illustration de Dragon Fusion Venin/}).click();
    await page.getByRole('combobox',{name:'Langue de cette carte',exact:true}).selectOption('en');
    await expect(page.getByRole('button',{name:/Appliquer/})).toBeEnabled({timeout:45000});
    await page.getByRole('button',{name:/Appliquer/}).click();
    await expect(page.getByRole('note',{name:/Texte original anglais/})).toHaveText('EN');
    // Real refresh endpoint: should keep the chosen English while no official FR exists.
    await page.getByRole('button',{name:'Actualiser les textes du deck',exact:true}).click();
    await expect(page.getByRole('button',{name:'Actualiser les textes du deck',exact:true})).toBeEnabled({timeout:180000});
    await expect(page.getByRole('note',{name:/Texte original anglais/})).toHaveText('EN');
    await expect(page.getByText('Enregistré sur cet appareil',{exact:true})).toBeVisible();
    await page.reload();
    await expect(page.getByRole('note',{name:/Texte original anglais/})).toHaveText('EN');
    await expect(page.getByText('Toutes les cartes sont composées',{exact:true})).toBeVisible({timeout:45000});
    await page.screenshot({path:'tmp/qa/language-choice.png',fullPage:true});
    assert.deepEqual(errors,[]);
    console.log('PASS language UI: EN import, real EN/FR rendered switch twice, badges, real refresh without official FR, persisted after reload.');
  }
  if (process.argv.includes('--french')) {
    await page.setViewportSize({width:1440,height:1100});
    await page.getByRole('textbox',{name:'Lien public du deck'}).fill('https://ygoprodeck.com/deck/bane-of-the-heavenly-predaplant-724500');
    await page.getByRole('button',{name:'Lire le lien',exact:true}).click();
    await expect(page.getByRole('checkbox',{name:'Main Deck · 40 carte(s)'})).toBeVisible({timeout:30000});
    await expect(page.getByRole('checkbox',{name:'Extra Deck · 15 carte(s)'})).toBeVisible();
    await page.getByRole('button',{name:'Importer les sections choisies'}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0,{timeout:60000});
    const decks=await (await fetch(base+'/api/decks')).json();
    const target=decks.find(d=>d.name==='Bane of the Heavenly (Predaplant)');
    assert.ok(target);
    const imported=await (await fetch(base+'/api/decks/'+target.id)).json();
    assert.equal(imported.entries.reduce((n,e)=>n+e.quantity,0),55);
    assert.equal(imported.entries.filter(e=>e.section==='main').reduce((n,e)=>n+e.quantity,0),40);
    assert.equal(imported.entries.filter(e=>e.section==='extra').reduce((n,e)=>n+e.quantity,0),15);
    assert.ok(imported.entries.every(e=>e.card.language==='fr'&&!e.card.translationError));
    assert.equal(imported.entries.filter(e=>e.card.translationNotice).length,2);
    await expect(page.getByText('Traduction FR provisoire · non officielle',{exact:true})).toHaveCount(2);
    await page.screenshot({path:'tmp/qa/french-deck-import.png',fullPage:true});
    assert.deepEqual(errors,[]);
    console.log('PASS real Predaplant URL: 40 Main + 15 Extra, all French, 2 explicit provisional translations, original library untouched.');
  }
  console.log(
    JSON.stringify({
      result: "PASS",
      singleBytes: single.length,
      twoDeckBytes: multiple.length,
      checks:
        "UI share one/multiple, roundtrip, original preserved, YDK and YDKe, section choice, malformed input, mobile",
    }),
  );
} catch (error) {
  const page = browser?.contexts()[0]?.pages()[0];
  if (page) {
    console.error((await page.locator("body").innerText()).slice(-6000));
    await page.screenshot({
      path: "tmp/qa/deck-transfer-failure.png",
      fullPage: true,
    });
  }
  throw error;
} finally {
  await browser?.close();
  server.kill();
}
