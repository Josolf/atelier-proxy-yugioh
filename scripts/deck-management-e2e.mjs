import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";

const directory = await mkdtemp(path.resolve("tmp/deck-management-"));
const base = "http://127.0.0.1:3017";
const server = spawn(process.execPath, ["server/index.mjs", "--production"], {
  env: { ...process.env, PORT: "3017", ATELIER_DATA_DIR: directory },
  windowsHide: true,
  stdio: "ignore",
});
let browser;
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base);
  await expect(page.getByText("Enregistré sur cet appareil", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await page.getByRole("button", { name: "Renommer", exact: true }).click();
  await page.getByLabel("Nouveau nom du deck").fill("Mon deck renommé");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ouvrir le deck Mon deck renommé", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Supprimer", exact: true }).click();
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  assert.equal((await (await fetch(base + "/api/decks")).json()).length, 1);
  await page.getByLabel("Nom du nouveau deck").fill("Deuxième deck");
  await page.getByRole("button", { name: "Créer un deck", exact: true }).click();
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  const row = page.locator(".library-item").filter({ has: page.getByRole("button", { name: "Ouvrir le deck Deuxième deck", exact: true }) });
  await row.getByRole("button", { name: "Supprimer", exact: true }).click();
  await row.getByRole("button", { name: "Confirmer la suppression" }).click();
  await expect(page.locator(".library-item")).toHaveCount(1);
  await page.reload();
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ouvrir le deck Mon deck renommé", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Supprimer", exact: true }).click();
  await page.getByRole("button", { name: "Confirmer la suppression" }).click();
  await expect(page.getByRole("button", { name: "Ouvrir le deck Nouveau deck", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Enregistré sur cet appareil", { exact: true })).toBeVisible();
  const decks = await (await fetch(base + "/api/decks")).json();
  assert.deepEqual(decks.map(d => d.name), ["Nouveau deck"]);
  assert.deepEqual(errors, []);
  console.log("OK: renommage, annulation, suppression du deck ouvert et du dernier deck, persistance après rechargement.");
} finally {
  await browser?.close();
  server.kill();
}
