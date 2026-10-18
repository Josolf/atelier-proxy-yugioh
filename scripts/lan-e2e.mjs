// Phone access and "À la table" view. Own isolated server on port 3023; the
// phone listener is bound to 127.0.0.1 so no firewall prompt appears.
import { chromium, devices, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";

const directory = await mkdtemp(path.resolve("tmp/lan-"));
const server = spawn(process.execPath, ["server/index.mjs", "--production"], {
  env: { ...process.env, PORT: "3023", ATELIER_DATA_DIR: path.join(directory, "decks"), ATELIER_NO_BROWSER: "1", ATELIER_NO_IDLE_EXIT: "1", ATELIER_LAN_HOST: "127.0.0.1" },
  windowsHide: true,
  stdio: "ignore",
});
const step = (m) => console.log("PASS: " + m);
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, name + ".png") });
let browser;
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch("http://127.0.0.1:3023/api/health")).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = [];
  desktop.on("pageerror", (e) => errors.push(e.message));
  await desktop.goto("http://localhost:3023");
  await desktop.getByRole("button", { name: "Essayer avec un deck découverte" }).click();
  await expect(desktop.getByText("Enregistré sur cet appareil", { exact: true })).toBeVisible({ timeout: 30000 });
  await desktop.getByRole("button", { name: "Ouvrir ce deck sur le téléphone" }).click();
  const dialog = desktop.getByRole("dialog", { name: "Accès depuis le téléphone" });
  await dialog.getByRole("button", { name: "Activer l’accès téléphone" }).click();
  await expect(dialog.getByRole("img", { name: /QR code de connexion au deck/ })).toBeVisible();
  const status = await (await fetch("http://127.0.0.1:3023/api/lan")).json();
  assert.equal(status.enabled, true);
  await expect(dialog.locator(".lan-pin")).toHaveText(status.pin.replace(/(\d{3})(\d{3})/, "$1 $2"));
  await shot(desktop, "lan-dialog");
  step("accès activé depuis le PC : QR code, adresse et code PIN affichés");

  // The phone opens the QR link (host rewritten to the loopback listener).
  const decks = await (await fetch("http://127.0.0.1:3023/api/decks")).json();
  const link = new URL(status.url);
  const phone = await browser.newContext({ ...devices["Pixel 7"] });
  const mobile = await phone.newPage();
  mobile.on("pageerror", (e) => errors.push(e.message));
  await mobile.goto(`http://127.0.0.1:${link.port}/t?k=${link.searchParams.get("k")}&deck=${decks[0].id}`);
  await expect(mobile).toHaveURL(new RegExp(`/table/${decks[0].id}$`));
  await expect(mobile.locator(".table-top strong")).toHaveText("Deck découverte");
  await expect(mobile.locator(".table-section")).toHaveCount(2);
  await shot(mobile, "table-deck");
  step("téléphone connecté par le QR code, deck ouvert directement");
  await mobile.locator(".table-section li button").first().click();
  await expect(mobile.locator(".table-sheet .table-text")).not.toBeEmpty();
  await expect(mobile.locator(".table-sheet img")).toBeVisible({ timeout: 60000 });
  await shot(mobile, "table-card");
  await mobile.getByRole("button", { name: "Fermer la carte" }).click();
  await mobile.getByRole("button", { name: "Main de départ" }).click();
  await expect(mobile.locator(".table-hand li")).toHaveCount(5);
  await shot(mobile, "table-hand");
  step("fiche de carte en français composée sur le téléphone, main de départ");

  // Read-only: writes and PC settings are refused from the phone.
  const write = await mobile.evaluate(() => fetch("/api/decks", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).then((r) => r.status));
  const settings = await mobile.evaluate(() => fetch("/api/lan").then((r) => r.status));
  assert.deepEqual([write, settings], [403, 403]);
  const stranger = await fetch(`http://127.0.0.1:${link.port}/api/decks`, { redirect: "manual" });
  assert.equal(stranger.headers.get("location"), "/t");
  step("lecture seule ; sans code, aucun accès");

  await dialog.getByRole("button", { name: "Désactiver l’accès téléphone" }).click();
  await expect(dialog.getByRole("button", { name: "Activer l’accès téléphone" })).toBeVisible();
  await assert.rejects(fetch(`http://127.0.0.1:${link.port}/api/decks`));
  step("désactivation : le téléphone n’a plus accès");
  assert.deepEqual(errors, []);
  console.log("PASS: accès téléphone et vue À la table, aucune erreur JavaScript.");
} finally {
  await browser?.close();
  server.kill();
}
