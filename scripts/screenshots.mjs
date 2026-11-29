// Regenerates the README screenshots in docs/screenshots on an isolated server
// (port 3030, empty temporary library: no personal deck is shown).
// Usage: node scripts/screenshots.mjs   (connection required)
import { chromium, devices, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir } from "node:fs/promises";
import path from "node:path";

const out = path.resolve("docs/screenshots");
await mkdir(out, { recursive: true });
const directory = await mkdtemp(path.resolve("tmp/screens-"));
const base = "http://localhost:3030";
const server = spawn(process.execPath, ["server/index.mjs", "--production"], {
  env: { ...process.env, PORT: "3030", ATELIER_DATA_DIR: path.join(directory, "decks"), ATELIER_NO_BROWSER: "1", ATELIER_NO_IDLE_EXIT: "1", ATELIER_LAN_HOST: "127.0.0.1" },
  windowsHide: true,
  stdio: "ignore",
});
const api = (p, body) =>
  fetch("http://127.0.0.1:3030" + p, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined).then(async (r) => {
    const v = await r.json();
    if (!r.ok) throw Error(v.error);
    return v;
  });
let browser;
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch("http://127.0.0.1:3030/api/health")).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  // A recent tournament deck entirely available in French, imported like the deck browser does.
  let resolved;
  for (const archetype of ["Snake-Eye", "Branded", "Yummy", "Ryzeal", "Fiendsmith"]) {
    const found = await api(`/api/deck-search?source=ygoprodeck&cursor=0&archetype=${archetype}&category=tournaments&legality=current`);
    for (const deck of found.decks.filter((d) => d.counts.side)) {
      try {
        const value = await api("/api/deck-resolve", { name: `${deck.name} · ${deck.author}`, ...deck.sections, missingLanguage: "fr" });
        if (value.entries.every((e) => e.card.language === "fr")) {
          resolved = value;
          break;
        }
      } catch {}
    }
    if (resolved) break;
  }
  if (!resolved) throw Error("Aucun deck entièrement en français trouvé.");
  await api("/api/decks/import", { decks: [{ ...resolved, entries: resolved.entries.map((e) => ({ ...e, key: crypto.randomUUID() })), settings: { bleed: 1, gap: 3 } }] });
  console.log("Deck :", resolved.name);

  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const shot = (name, target = page) => target.screenshot({ path: path.join(out, name + ".png") }).then(() => console.log("  " + name));
  await page.goto(base);
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({ timeout: 240000 });
  await page.waitForTimeout(800);
  await shot("01-atelier");
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await page.waitForTimeout(300);
  await shot("02-atelier-sombre");
  await page.evaluate(() => delete document.documentElement.dataset.theme);

  await page.getByRole("button", { name: "Planches A4" }).click();
  await page.waitForTimeout(800);
  await shot("03-planches-a4");
  await page.getByRole("button", { name: "Statistiques" }).click();
  await page.waitForTimeout(500);
  await shot("04-statistiques");
  await page.getByRole("button", { name: "Cartes", exact: true }).click();

  await page.locator(".deck-card .card-visual").nth(1).click();
  await expect(page.getByRole("dialog", { name: "Illustration et détails" }).locator(".editor-preview img")).toBeVisible({ timeout: 60000 });
  await page.waitForTimeout(800);
  await shot("05-editeur-de-carte");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Explorer les decks" }).first().click();
  const explorer = page.getByRole("dialog", { name: "Explorer les decks" });
  await explorer.getByRole("button", { name: /^Archétype : / }).click();
  await explorer.getByLabel("Chercher un archétype").fill("snake");
  await explorer.getByRole("option", { name: /^Snake-Eye/ }).click();
  await explorer.getByLabel("Type de deck").selectOption("tournaments");
  await expect(explorer.locator(".browser-tile").nth(7)).toBeVisible({ timeout: 90000 });
  await page.waitForTimeout(4000);
  await shot("06-explorer-les-decks");
  await explorer.locator(".browser-tile").first().click();
  await expect(explorer.locator(".browser-list li").first()).toBeVisible({ timeout: 30000 });
  await explorer.locator(".browser-list li").nth(1).hover();
  await expect(explorer.locator(".browser-hover .card-preview-image img")).toBeVisible({ timeout: 60000 });
  await page.waitForTimeout(800);
  await shot("07-detail-et-apercu");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Tester le deck" }).click();
  const board = page.getByRole("dialog", { name: "Tester le deck" });
  const hand = board.locator(".test-hand .test-card");
  await expect(hand.first()).toBeVisible();
  // A small opening: a monster Normal Summoned and a Spell/Trap set, then a card hovered.
  for (const action of ["Invoquer Normalement", "Poser (face verso)"]) {
    for (let i = 0; i < (await hand.count()); i++) {
      await hand.nth(i).click();
      const button = board.getByRole("button", { name: action, exact: true });
      if (await button.count()) {
        await button.click();
        if (await board.locator(".test-pending").count()) await board.getByRole("button", { name: "Sans sacrifice (effet)" }).click();
        break;
      }
    }
  }
  await board.locator(".test-board-wrap").click({ position: { x: 20, y: 20 } });
  await hand.first().hover();
  await page.waitForTimeout(800);
  await shot("08-tester-le-deck");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Fichiers pour machine de découpe…" }).click();
  await page.waitForTimeout(400);
  await shot("09-machines-de-decoupe");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Changements annoncés", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.locator(".banlist-panel").scrollIntoViewIfNeeded();

  // Phone view: own small window, as a phone opening the QR code link.
  await page.getByRole("button", { name: "Accès depuis le téléphone" }).click();
  const lan = page.getByRole("dialog", { name: "Accès depuis le téléphone" });
  await lan.getByRole("button", { name: "Activer l’accès téléphone" }).click();
  await expect(lan.locator(".qr-code svg")).toBeVisible();
  const status = await api("/api/lan");
  // The local address of the machine is not shown in the picture.
  await lan.locator(".lan-address").evaluate((el) => (el.textContent = "http://192.168.1.20:3080"));
  await lan.locator(".lan-info .fine").first().evaluate((el) => el.remove()).catch(() => {});
  await shot("10-acces-telephone");
  const link = new URL(status.url);
  const phone = await browser.newContext({ ...devices["Pixel 7"] });
  const mobile = await phone.newPage();
  const decks = await api("/api/decks");
  await mobile.goto(`http://127.0.0.1:${link.port}/t?k=${link.searchParams.get("k")}&deck=${decks[0].id}`);
  await expect(mobile.locator(".table-section").first()).toBeVisible({ timeout: 30000 });
  await mobile.screenshot({ path: path.join(out, "11-telephone-deck.png") });
  await mobile.locator(".table-section li button").nth(2).click();
  await expect(mobile.locator(".table-sheet img")).toBeVisible({ timeout: 60000 });
  await mobile.waitForTimeout(500);
  await mobile.screenshot({ path: path.join(out, "12-telephone-carte.png") });
  console.log("  11-telephone-deck, 12-telephone-carte");
  await api("/api/lan", { enabled: false });
} finally {
  await browser?.close();
  server.kill();
}
