// Browser scenario for the comfort features: undo, search filters and infinite
// loading, favourites, sorting, statistics, list export/import, recent decks,
// comparison, sheet selection, calibration, marking, theme, backups and quit.
// Starts its own isolated server (port 3018, temporary library).
import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";

const directory = await mkdtemp(path.resolve("tmp/features-"));
const base = "http://localhost:3018";
const server = spawn(process.execPath, ["server/index.mjs", "--production"], {
  env: { ...process.env, PORT: "3018", ATELIER_DATA_DIR: path.join(directory, "decks"), ATELIER_NO_BROWSER: "1" },
  windowsHide: true,
  stdio: "ignore",
});
const step = (message) => console.log("PASS: " + message);
let browser;
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch("http://127.0.0.1:3018/api/health")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  await context.addInitScript(() => delete window.showSaveFilePicker);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await expect(page.getByText("Enregistré sur cet appareil", { exact: true })).toBeVisible({ timeout: 20000 });

  // Discovery deck from the empty Cards view (all nine sample IDs resolve).
  await page.getByRole("button", { name: "Essayer avec un deck découverte" }).click();
  await expect(page.locator(".deck-card")).toHaveCount(9, { timeout: 30000 });
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({ timeout: 120000 });
  await expect(page.locator(".section-limit").first()).toContainText("40 minimum");
  step("deck découverte complet depuis la vue Cartes, limite du Main signalée");

  // Undo: trash button, then Ctrl+Z; clear deck, then the toast button.
  const first = await page.locator(".deck-card h3").first().innerText();
  await page.getByRole("button", { name: `Supprimer ${first}`, exact: true }).click();
  await expect(page.locator(".deck-card")).toHaveCount(8);
  await expect(page.locator(".undo-toast")).toContainText(first);
  await page.locator("body").press("Control+z");
  await expect(page.locator(".deck-card")).toHaveCount(9);
  await page.getByRole("button", { name: "Vider", exact: true }).click();
  await page.getByRole("button", { name: "Vider le deck", exact: true }).click();
  await expect(page.locator(".deck-card")).toHaveCount(0);
  await page.locator(".undo-toast").getByRole("button", { name: "Annuler" }).click();
  await expect(page.locator(".deck-card")).toHaveCount(9);
  step("annulation par Ctrl+Z et par le bouton, suppression et vidage");

  // Sorting by name changes only the display order.
  await page.getByLabel("Trier les cartes par").selectOption("name");
  const names = await page.locator('section[aria-label="Main Deck"] .deck-card h3').allInnerTexts();
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" })));
  await page.reload();
  await expect(page.getByLabel("Trier les cartes par")).toHaveValue("name");
  step("tri par nom mémorisé après rechargement");

  // Statistics.
  await page.getByRole("button", { name: "Statistiques", exact: true }).click();
  await expect(page.locator(".stats-tile").first()).toContainText("cartes dans le Main Deck");
  await expect(page.locator(".stats-table tbody tr")).toHaveCount(5);
  await page.getByRole("button", { name: "Cartes", exact: true }).click();
  step("statistiques du Main Deck");

  // Announced (non-official) banlist change, previewed before printing.
  await page.getByRole("button", { name: "Changements annoncés", exact: true }).click();
  const announced = page.getByRole("dialog", { name: "Changements de banlist annoncés" });
  await announced.getByLabel("Carte du deck ouvert").selectOption({ label: "Dragon Blanc aux Yeux Bleus" });
  await announced.getByLabel("Nouveau statut annoncé").selectOption("0");
  await announced.getByRole("button", { name: /^Ajouter « Dragon Blanc aux Yeux Bleus »/ }).click();
  await expect(announced.locator(".announced-list li")).toHaveCount(1);
  await announced.getByRole("button", { name: "Terminé" }).click();
  await expect(page.locator(".banlist-preview")).toContainText("1 carte de ce deck change de statut");
  const blueEyes = page.locator(".deck-card").filter({ hasText: "Dragon Blanc aux Yeux Bleus" });
  await expect(blueEyes.locator(".ban-change-chip")).toHaveText("libre → ⊘");
  await expect(blueEyes.locator(".ban-badge")).toHaveCount(0);
  await page.getByRole("button", { name: "Changements annoncés", exact: true }).last().click();
  await expect(blueEyes.locator(".ban-badge.announced")).toHaveText("⊘*");
  await expect(blueEyes.locator(".restriction-warning")).toHaveText("Interdite");
  await page.getByRole("button", { name: /^En vigueur/ }).click();
  await expect(blueEyes.locator(".ban-badge")).toHaveCount(0);
  const prefs = await (await fetch("http://127.0.0.1:3018/api/preferences")).json();
  assert.equal(prefs.anticipated.length, 1);
  step("changement de banlist annoncé : aperçu, repères sur la carte, retour à la liste en vigueur");

  // List export, then re-import into a new deck with its sections.
  await page.getByRole("button", { name: "Exporter la liste du deck" }).click();
  const list = await page.locator("#deck-list-export").inputValue();
  assert.match(list, /^Main Deck \(5\)\n/);
  assert.match(list, /\n\nExtra Deck \(4\)\n/);
  await page.getByRole("button", { name: "Copier le lien ydke://" }).click();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^ydke:\/\/[A-Za-z0-9+/=]+![A-Za-z0-9+/=]*![A-Za-z0-9+/=]*!$/);
  const ydk = page.waitForEvent("download");
  await page.getByRole("button", { name: "Fichier .ydk" }).click();
  const ydkText = await readFile(await (await ydk).path(), "utf8");
  assert.match(ydkText, /#main\n(\d+\n){5}#extra\n(\d+\n){4}!side\n/);
  await page.getByRole("button", { name: "Fermer", exact: true }).last().click();
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await page.getByLabel("Nom du nouveau deck").fill("Copie par liste");
  await page.getByRole("button", { name: "Créer un deck", exact: true }).click();
  await page.getByRole("button", { name: "Coller une liste de cartes" }).click();
  await page.locator("#deck-list").fill(list.replace("Main Deck (5)", "Side Deck").replace(/\n1x Force de Miroir/, ""));
  await page.getByRole("button", { name: "Ajouter la liste", exact: true }).click();
  await expect(page.locator('section[aria-label="Side Deck"] .deck-card')).toHaveCount(4, { timeout: 60000 });
  await expect(page.locator('section[aria-label="Extra Deck"] .deck-card')).toHaveCount(4);
  step("export texte / YDK / YDKe et réimport avec sections");

  // Recent decks menu switches back; comparison of the two decks.
  await page.getByRole("button", { name: "Decks récents" }).click();
  await page.getByRole("menuitem", { name: /Deck découverte/ }).click();
  await expect(page.getByLabel("Nom du deck")).toHaveValue("Deck découverte");
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  const boxes = page.locator(".library-item .multi-deck-select input");
  await expect(boxes).toHaveCount(2);
  for (const box of await boxes.all()) await box.check();
  await page.getByRole("button", { name: "Comparer les 2 decks cochés" }).click();
  const compare = page.getByRole("dialog", { name: /Comparer/ });
  await expect(compare.getByRole("region", { name: "En commun" }).locator("li")).toHaveCount(8);
  await expect(compare.locator(".compare-column").filter({ hasText: "Seulement dans « Deck découverte »" }).locator("li")).toHaveCount(1);
  await compare.getByRole("button", { name: "Fermer", exact: true }).last().click();
  await expect(page.getByText("Sauvegardes automatiques")).toBeVisible();
  await page.getByRole("button", { name: "Sauvegarder maintenant" }).click();
  await expect(page.getByText("Sauvegarde créée.")).toBeVisible();
  await page.getByRole("button", { name: "Fermer", exact: true }).last().click();
  step("decks récents, comparaison et sauvegarde manuelle");

  // Search: filters alone, infinite loading, favourites persisted.
  await page.getByLabel("Catégorie de carte").selectOption("spell");
  await expect(page.locator(".result-count")).toHaveText(/\d+ cartes trouvées/, { timeout: 60000 });
  await expect(page.locator(".result")).toHaveCount(40);
  await page.locator(".load-more").scrollIntoViewIfNeeded();
  await expect(page.locator(".result")).toHaveCount(80, { timeout: 30000 });
  const favorite = await page.locator(".result h3").first().innerText();
  await page.getByRole("button", { name: `Ajouter ${favorite} aux favoris` }).click();
  const added = await page.locator(".result h3").nth(1).innerText();
  await page.getByRole("button", { name: `Ajouter ${added} au deck`, exact: true }).click();
  await page.getByLabel("Catégorie de carte").selectOption("");
  await expect(page.getByRole("region", { name: "Cartes favorites" })).toContainText(favorite);
  await expect(page.getByRole("region", { name: "Cartes ajoutées récemment" })).toContainText(added);
  await expect(page.getByText("Enregistré sur cet appareil", { exact: true })).toBeVisible({ timeout: 15000 });
  await page.reload();
  await expect(page.getByRole("region", { name: "Cartes favorites" })).toContainText(favorite, { timeout: 20000 });
  step("filtres seuls, chargement au défilement, favoris et récents persistants");

  // Sheet range: invalid input blocks, valid range prints only that sheet.
  const deck = page.locator(".deck-card");
  for (let i = 0; i < 2; i++) await page.locator(".deck-card").first().getByRole("button", { name: /^Ajouter un exemplaire/ }).click();
  await expect(deck).toHaveCount(10);
  await page.getByLabel("Planches à imprimer", { exact: true }).fill("3");
  await expect(page.getByText("Choisissez des planches entre 1 et 2.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Imprimer les planches" })).toBeDisabled();
  await page.getByLabel("Planches à imprimer", { exact: true }).fill("2");
  const job = page.waitForRequest((r) => r.url().endsWith("/api/print-jobs"));
  await page.getByRole("button", { name: "Imprimer les planches" }).click();
  const body = JSON.parse((await job).postData());
  assert.deepEqual(body.sheets, [1]);
  assert.ok(body.images.length >= 1 && body.images.length <= 2, "seules les cartes de la planche 2 sont envoyées");
  await expect(page.getByText(/Planche prête|La fenêtre d’impression s’ouvre/)).toBeVisible({ timeout: 60000 });
  const printed = await (await fetch(await page.locator(".print-fallback a").getAttribute("href"))).text();
  assert.equal((printed.match(/<section class="sheet">/g) || []).length, 1);
  assert.match(printed, /2\/2/);
  step("sélection de planches validée et appliquée à l’impression");

  // Duplex offset + calibration sheet; custom marking.
  await page.getByLabel("Ajouter les dos Yu-Gi-Oh! (recto-verso)", { exact: true }).check();
  await page.getByLabel("Décalage horizontal du verso (mm)").fill("1.2");
  await page.getByLabel("Décalage vertical du verso (mm)").fill("-0.5");
  const calibration = page.waitForEvent("download");
  await page.getByRole("button", { name: "Télécharger la feuille de calibration" }).click();
  const pdf = await PDFDocument.load(await readFile(await (await calibration).path()));
  assert.equal(pdf.getPageCount(), 2);
  await page.getByLabel("Marquage des cartes", { exact: true }).fill("TEST-ATELIER");
  await page.getByLabel("Marquage des cartes", { exact: true }).press("Enter");
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({ timeout: 120000 });
  await expect(page.getByText("Enregistré sur cet appareil", { exact: true })).toBeVisible({ timeout: 15000 });
  const saved = (await (await fetch("http://127.0.0.1:3018/api/decks")).json()).find((d) => d.name === "Deck découverte");
  const settings = (await (await fetch(`http://127.0.0.1:3018/api/decks/${saved.id}`)).json()).settings;
  assert.deepEqual([settings.backOffsetX, settings.backOffsetY, settings.mark, settings.duplex], [1.2, -0.5, "TEST-ATELIER", true]);
  step("décalage du verso, feuille de calibration de 2 pages et marquage enregistrés");

  // Theme cycles auto → light → dark and survives a reload.
  await page.getByRole("button", { name: /^Thème/ }).click();
  await page.getByRole("button", { name: /^Thème/ }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
  await page.reload();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
  await expect(page.getByRole("button", { name: "Thème : sombre" })).toBeVisible();
  step("thème sombre mémorisé et appliqué dès le chargement");

  // Quit stops the server.
  await page.getByRole("button", { name: "Quitter Atelier Proxy" }).click();
  await page.getByRole("button", { name: "Quitter", exact: true }).click();
  await expect(page.getByText("Atelier Proxy est fermé.")).toBeVisible();
  await new Promise((r) => setTimeout(r, 800));
  await assert.rejects(fetch("http://127.0.0.1:3018/api/health"));
  step("Quitter enregistre puis arrête le serveur");
  assert.deepEqual(errors, []);
  console.log("PASS: fonctionnalités de confort, aucune erreur JavaScript.");
} finally {
  await browser?.close();
  server.kill();
}
