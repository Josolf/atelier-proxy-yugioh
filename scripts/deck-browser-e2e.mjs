// Deck browser scenario against the live sources (connection required).
// Starts its own isolated server (port 3020, temporary library).
import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";

const directory = await mkdtemp(path.resolve("tmp/deck-browser-"));
const server = spawn(process.execPath, ["server/index.mjs", "--production"], {
  env: { ...process.env, PORT: "3020", ATELIER_DATA_DIR: path.join(directory, "decks"), ATELIER_NO_BROWSER: "1", ATELIER_NO_IDLE_EXIT: "1" },
  windowsHide: true,
  stdio: "ignore",
});
const step = (m) => console.log("PASS: " + m);
let browser;
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch("http://127.0.0.1:3020/api/health")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://localhost:3020" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:3020");
  await expect(page.getByText("Enregistré sur cet appareil", { exact: true })).toBeVisible({ timeout: 20000 });
  await page.getByRole("button", { name: "Explorer les decks" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Explorer les decks" });
  const tiles = dialog.locator(".browser-tile");
  await expect(tiles.first()).toBeVisible({ timeout: 60000 });
  step("decks récents des deux sources à l’ouverture");

  // Archetype filter: full list, searchable through a French card name.
  await dialog.getByRole("button", { name: /^Archétype : / }).click();
  await dialog.getByLabel("Chercher un archétype").fill("ryz");
  await dialog.getByRole("option", { name: /^Ryzeal/ }).click();
  await expect(dialog.locator(".chip")).toContainText("Archétype : Ryzeal");
  await expect(tiles.first()).toBeVisible({ timeout: 60000 });
  await dialog.getByRole("button", { name: /^Archétype : Ryzeal/ }).click();
  await dialog.getByRole("option", { name: "Tous les archétypes" }).click();
  await expect(dialog.locator(".chip")).toHaveCount(0);
  step("filtre archétype : liste complète, recherche, retour à tous les archétypes");

  // French card name → card chip; archetype found through a French name.
  const search = dialog.getByLabel("Rechercher des decks par carte, archétype, nom ou auteur");
  await search.fill("angetel");
  await expect(dialog.locator(".browser-suggestions li").filter({ hasText: "Angelechy" }).first()).toBeVisible({ timeout: 20000 });
  await dialog.locator(".browser-suggestions li").filter({ hasText: "Archétype" }).first().click();
  await expect(dialog.locator(".chip")).toContainText("Archétype : Angelechy");
  await dialog.getByLabel("Type de deck").selectOption("tournaments");
  await expect(tiles.first()).toBeVisible({ timeout: 60000 });
  await expect(tiles.first()).toContainText(/Angelechy/i);
  step("archétype retrouvé depuis un nom français, decks de tournoi");

  // Card filter, then exclusion.
  await search.fill("Floraison de Cendres");
  await dialog.locator(".browser-suggestions li").filter({ hasText: "Carte" }).first().click();
  await expect(dialog.locator(".chip.card")).toContainText("Floraison de Cendres");
  await expect(tiles.first()).toBeVisible({ timeout: 60000 });
  await dialog.locator(".chip.card .chip-action").click();
  await expect(dialog.locator(".chip.exclude")).toContainText("Floraison de Cendres");
  await page.waitForTimeout(800);
  await expect(dialog.locator(".browser-status")).not.toContainText("Recherche dans", { timeout: 60000 });
  step("carte incluse puis exclue par son nom français");
  await dialog.locator(".chip.exclude button").click();

  // Banlist filter: every shown deck is legal for the current TCG list.
  await dialog.getByLabel("Filtre banlist", { exact: true }).selectOption("current");
  await expect(tiles.first()).toBeVisible({ timeout: 60000 });
  await page.waitForTimeout(1000);
  const legal = await dialog.locator(".browser-tile .legality").allInnerTexts();
  assert.ok(legal.length > 0 && legal.every((t) => /Conforme TCG/.test(t)), legal.join(" | "));
  step(`filtre banlist : ${legal.length} deck(s) conformes uniquement`);

  // Oldest first.
  await dialog.getByLabel("Trier les decks par").selectOption("old");
  await expect(tiles.first()).toBeVisible({ timeout: 60000 });
  step("tri par ancienneté");

  // Detail with French names, ydke link, import as a new deck.
  await tiles.first().click();
  const detail = dialog.locator(".browser-detail");
  await expect(detail.locator(".browser-list li").first()).not.toContainText(/^\d+× Carte \d+$/, { timeout: 20000 });
  // Hovering a card of the deck shows it large in place of the results.
  await detail.locator(".browser-list li").first().hover();
  await expect(dialog.locator(".browser-hover .card-preview h3")).not.toBeEmpty();
  await expect(dialog.locator(".browser-hover .card-preview-text")).not.toBeEmpty();
  await expect(dialog.locator(".browser-main")).toHaveClass(/covered/);
  await expect(dialog.locator(".browser-hover .card-preview-image img")).toBeVisible({ timeout: 45000 });
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "browser-hover.png") });
  await dialog.locator(".browser-status").hover({ force: true }).catch(() => {});
  await page.mouse.move(200, 400);
  await expect(dialog.locator(".browser-hover")).toHaveCount(0);
  step("survol d’une carte du deck : aperçu en grand à la place des résultats");
  await detail.getByRole("button", { name: "Copier le lien ydke://" }).click();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^ydke:\/\//);
  const name = await detail.locator("h3").innerText();
  await detail.getByLabel("Cartes sans français officiel").selectOption("en");
  await detail.getByRole("button", { name: "Importer comme nouveau deck" }).click();
  await expect(dialog).toBeHidden({ timeout: 90000 });
  await expect(page.getByLabel("Nom du deck")).toHaveValue(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  await expect(page.locator('section[aria-label="Main Deck"] .deck-card').first()).toBeVisible();
  step(`« ${name} » importé comme nouveau deck`);
  assert.deepEqual(errors, []);
  console.log("PASS: navigateur de decks complet, aucune erreur JavaScript.");
} finally {
  await browser?.close();
  server.kill();
}
