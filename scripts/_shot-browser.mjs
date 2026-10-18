import { chromium, expect } from "@playwright/test";
const out = process.argv[2];
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  for (let i = 0; i < 60; i++) { try { if ((await fetch("http://127.0.0.1:3001/api/health")).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
  await page.goto("http://localhost:3001");
  await page.getByRole("button", { name: "Explorer les decks" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Explorer les decks" });
  await expect(dialog.locator(".browser-tile").first()).toBeVisible({ timeout: 60000 });
  await page.screenshot({ path: out + "/browser-1.png" });
  await dialog.getByLabel("Rechercher des decks par carte, archétype, nom ou auteur").fill("ryzeal");
  await dialog.locator(".browser-suggestions li").filter({ hasText: "Archétype" }).first().click();
  await dialog.getByLabel("Type de deck").selectOption("tournaments");
  await expect(dialog.locator(".browser-tile").first()).toBeVisible({ timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out + "/browser-2.png" });
  await dialog.locator(".browser-tile").first().click();
  await expect(dialog.locator(".browser-list li").first()).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out + "/browser-3.png" });
  console.log("errors", errors);
} finally { await browser.close(); }
