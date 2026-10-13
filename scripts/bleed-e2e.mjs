// Isolated regression: never opens or writes the user's personal deck library.
import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { PDFDocument, PDFName } from "pdf-lib";
import { mergeCatalog } from "../server/catalog-merge.mjs";
const duplex = process.argv.includes("--duplex");
const edge = process.argv.includes("--edge");
const strips = process.argv.includes("--strips");
const prefix = edge ? "edge" : duplex ? "duplex" : "bleed";

await mkdir("tmp/qa", { recursive: true });
const dataDir = await mkdtemp(path.resolve("tmp/qa/bleed-decks-"));
const base = "http://localhost:3012";
const server = spawn(process.execPath, ["server/index.mjs", "--production"], {
  env: {
    ...process.env,
    PORT: "3012",
    ATELIER_DATA_DIR: dataDir,
    ATELIER_NO_BROWSER: "1",
  },
  windowsHide: true,
  stdio: ["ignore", "pipe", "pipe"],
});
let browser;
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Test server timeout")),
      15000,
    );
    server.once("error", reject);
    server.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited ${code}`));
    });
    server.stdout.on("data", (data) => {
      if (String(data).includes(base)) {
        clearTimeout(timer);
        resolve();
      }
    });
    server.stderr.on("data", (data) => process.stderr.write(data));
  });
  const snapshot = JSON.parse(await readFile(".cache/catalog-v3.json", "utf8"));
  const ids = [
    14558127, 89631139, 83764719, 44095762, 16178681, 84013237, 44508094,
    23995346, 38342335,
  ];
  const catalog = mergeCatalog(snapshot, []);
  const found = ids
    .map((id) => catalog.find((c) => c.id === id))
    .filter(Boolean);
  const cards = duplex ? found.slice(0, 3) : found;
  assert.ok(cards.length >= 2);
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    acceptDownloads: true,
  });
  await context.addInitScript(() => {
    delete window.showSaveFilePicker;
    window.print = () => {
      window.__printCalls = (window.__printCalls || 0) + 1;
    };
  });
  await context.route("**/api/catalog/status", (route) =>
    route.fulfill({
      json: {
        state: "ready",
        total: cards.length,
        french: cards.length,
        warnings: [],
        error: "",
      },
    }),
  );
  await context.route("**/api/cards?**", (route) =>
    route.fulfill({ json: { data: cards, total: cards.length } }),
  );
  const entries = cards.map((card, i) => ({
    key: `bleed-${i}`,
    card,
    quantity: i === 0 ? 11 - cards.length : 1,
    artId: card.card_images[0].id,
  }));
  const seeded = await context.request.post(base + "/api/decks", {
    data: {
      name: "Contrôle fond perdu",
      entries,
      settings: { gap: 2, marks: true, dpi: 350 },
    },
  });
  assert.ok(seeded.ok(), await seeded.text());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  const ready = () =>
    expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({
      timeout: 90000,
    });
  const saved = async () => {
    // Allow the app's debounce to start; the previous "saved" label can still
    // be present for one React frame immediately after a checkbox change.
    await page.waitForTimeout(1200);
    await expect(
      page.getByText("Enregistré sur cet appareil", { exact: true }),
    ).toBeVisible({ timeout: 15000 });
  };
  await ready();
  if (strips) {
    await page.getByLabel("Lignes horizontales pour massicot", { exact: true }).check();
    await saved();
    await page.reload();
    await ready();
    await expect(
      page.getByLabel("Lignes horizontales pour massicot", { exact: true }),
    ).toBeChecked();
  }
  await page
    .getByLabel("Aspect du fond perdu", { exact: true })
    .selectOption(edge ? "edge" : "black");
  const bleed = page.getByLabel("Fond perdu par côté", { exact: true });
  const gap = page.getByLabel("Espacement entre les cartes", { exact: true });
  await expect(bleed).toHaveValue("1");
  await expect(gap).toHaveValue("3");
  await bleed.selectOption("0");
  await gap.selectOption("2");
  await saved();
  await page.reload();
  await ready();
  await expect(bleed).toHaveValue("0");
  await expect(gap).toHaveValue("2");
  await bleed.selectOption("0.5");
  await saved();
  await page.reload();
  await ready();
  await expect(bleed).toHaveValue("0.5");
  await bleed.selectOption("1");
  await expect(gap).toHaveValue("3");
  await saved();
  await page.getByRole("button", { name: "Planches A4", exact: true }).click();
  await expect(page.locator(".paper-bleed rect")).toHaveCount(edge ? 0 : 9);
  if (edge) {
    await expect(page.locator(".paper-bleed use")).toHaveCount(72);
    await expect(page.locator(".trim-hints line")).toHaveCount(72);
    await expect(page.locator(".paper-card clipPath rect").first()).toHaveAttribute("rx", "1");
    await expect(page.locator(".paper-card image").first()).not.toHaveAttribute("clip-path", /./);
    // Close-up of the entire print sheet, with guides hidden for seam checks.
    await page.addStyleTag({content: ".paper {width:1000px!important;max-width:none!important}.paper-cut-marks {visibility:hidden}"});
    await page.locator(".paper").screenshot({path:"tmp/qa/edge-seam-preview.png"});
    await page.locator("style").last().evaluate(el=>el.remove());
    await bleed.selectOption("0");
    await expect(page.locator(".paper-card image").first()).toHaveAttribute("clip-path", /trim-preview/);
    await bleed.selectOption("1");
    await expect(
      page.getByLabel("Micro-repères de centrage 59 × 86 mm", { exact: true }),
    ).toBeChecked();
    await page.getByLabel("Micro-repères de centrage 59 × 86 mm", { exact: true }).uncheck();
    await expect(page.locator(".trim-hints line")).toHaveCount(0);
    await page.getByLabel("Micro-repères de centrage 59 × 86 mm", { exact: true }).check();
  }
  if (strips)
    await expect(page.locator(".paper-strip-lines line")).toHaveCount(4);
  if (!edge) {
    const rect = await page
      .locator(".paper-bleed rect")
      .first()
      .evaluate((el) => ({
        w: el.getAttribute("width"),
        h: el.getAttribute("height"),
      }));
    assert.deepEqual(rect, { w: "61", h: "88" });
  }
  await page.screenshot({ path: "tmp/qa/bleed-ui.png", fullPage: true });
  if (duplex) {
    await page.getByLabel("Résolution de composition", { exact: true }).selectOption("1200");
    await page.getByLabel("Ajouter les dos Yu-Gi-Oh! (recto-verso)", { exact: true }).check();
    await saved();
    await page.reload();
    await ready();
    await expect(page.getByLabel("Résolution de composition", { exact: true })).toHaveValue(
      "1200",
    );
    await expect(
      page.getByLabel("Ajouter les dos Yu-Gi-Oh! (recto-verso)", { exact: true }),
    ).toBeChecked();
    await page
      .getByRole("button", { name: "Planches A4", exact: true })
      .click();
    await page.getByLabel("Planche suivante").click();
    await expect(page.getByRole("img", {name:"Dos Yu-Gi-Oh! TCG"})).toHaveCount(9);
    await page.screenshot({ path: "tmp/qa/duplex-ui.png", fullPage: true });
    await page.getByLabel("Planche suivante").click();
    await page.getByLabel("Planche suivante").click();
    await expect(page.getByRole("img", {name:"Dos Yu-Gi-Oh! TCG"})).toHaveCount(1);
    const position = await page
      .locator(".paper-card image")
      .evaluate((el) => [el.getAttribute("x"), el.getAttribute("y")]);
    assert.ok(
      parseFloat(position[0]) > 120,
      "Last back must be on the right, not behind an empty cell",
    );
  }
  const downloading = page.waitForEvent("download", { timeout: 180000 });
  await page
    .getByRole("button", { name: "Enregistrer le ZIP…", exact: true })
    .click();
  const download = await downloading;
  await download.saveAs(`tmp/qa/${prefix}.zip`);
  const zip = await JSZip.loadAsync(await readFile(`tmp/qa/${prefix}.zip`));
  const mainPdf = Object.keys(zip.files).find(
    (n) => n.endsWith(".pdf") && !n.includes("/"),
  );
  await writeFile(
    `tmp/qa/${prefix}-export.pdf`,
    await zip.file(mainPdf).async("uint8array"),
  );
  for (const [name, file] of Object.entries(zip.files)) {
    if (name.startsWith("planches/") && name.endsWith(".pdf")) {
      const bytes = await file.async("uint8array");
      assert.equal(
        (await PDFDocument.load(bytes)).getPageCount(),
        duplex ? 2 : 1,
      );
      await writeFile(`tmp/qa/${prefix}-${path.basename(name)}`, bytes);
    }
  }
  assert.equal(
    JSON.parse(await zip.file("deck.json").async("string")).settings.bleed,
    1,
  );
  assert.match(
    await zip.file("LIRE-AVANT-IMPRESSION.txt").async("string"),
    edge
      ? /Fond perdu par prolongement des bordures : 1 mm/
      : /Fond perdu noir : 1 mm/,
  );
  if (duplex) {
    const doc = await PDFDocument.load(
      await zip.file(mainPdf).async("uint8array"),
    );
    assert.equal(doc.getPageCount(), 4);
    const frontObjects = doc
      .getPage(0)
      .node.Resources()
      .lookup(PDFName.of("XObject"));
    for (const key of frontObjects.keys()) {
      const stream = frontObjects.lookup(key);
      assert.equal(stream.dict.lookup(PDFName.of("Width")).asNumber(), 2787);
      assert.equal(stream.dict.lookup(PDFName.of("Height")).asNumber(), 4063);
    }
    const backObjects = doc
      .getPage(1)
      .node.Resources()
      .lookup(PDFName.of("XObject"));
    const back = backObjects.lookup(backObjects.keys()[0]);
    assert.equal(back.dict.lookup(PDFName.of("Width")).asNumber(), 927);
    const savedSettings = JSON.parse(
      await zip.file("deck.json").async("string"),
    ).settings;
    assert.equal(savedSettings.duplex, true);
    assert.equal(savedSettings.dpi, 1200);
    // Second export uses cached high-resolution renders; exercise short edge + 0.5 mm.
    await page.getByLabel("Retournement recto-verso", { exact: true }).selectOption("short");
    await bleed.selectOption("0.5");
    await saved();
    await expect(page.locator(".paper-card image")).toHaveAttribute("transform", /rotate\(180/);
    const secondDownload = page.waitForEvent("download", { timeout: 120000 });
    await page
      .getByRole("button", { name: "Enregistrer le ZIP…", exact: true })
      .click();
    await (await secondDownload).saveAs("tmp/qa/duplex-short.zip");
    const secondZip = await JSZip.loadAsync(
      await readFile("tmp/qa/duplex-short.zip"),
    );
    await writeFile(
      "tmp/qa/duplex-short.pdf",
      await secondZip.file(mainPdf).async("uint8array"),
    );
    assert.match(
      await secondZip.file("LIRE-AVANT-IMPRESSION.txt").async("string"),
      /bords courts/,
    );
  }
  const responsePromise = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/print-jobs") && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Imprimer les planches", exact: true })
    .click();
  const jobResponse = await responsePromise;
  if (!jobResponse.ok()) throw new Error(await jobResponse.text());
  // Large 1200 ppp uploads can evict DevTools response bodies; inspect the UI
  // result of the actual application fetch instead of depending on that cache.
  const jobLink = page.getByRole("link", {
    name: "Rouvrir la planche d’impression",
  });
  await expect(jobLink).toBeVisible({ timeout: 15000 });
  const jobUrl = await jobLink.getAttribute("href");
  const printPage = await context.newPage();
  await printPage.goto(jobUrl);
  await expect(printPage.locator("#print-button")).toBeEnabled();
  await expect(printPage.locator(".bleed-layer rect")).toHaveCount(
    edge ? 0 : duplex ? 20 : 10,
  );
  if (edge) {
    await expect(printPage.locator(".edge-bleed")).toHaveCount(
      duplex ? 160 : 80,
    );
    await expect(printPage.locator(".trim-hints line")).toHaveCount(
      duplex ? 160 : 80,
    );
  }
  if (strips)
    await expect(printPage.locator(".strip-lines line")).toHaveCount(
      duplex ? 12 : 6,
    );
  if (duplex) {
    await expect(printPage.locator(".sheet")).toHaveCount(4);
    await expect(printPage.locator("image[transform]")).toHaveCount(10);
    await expect(
      printPage.getByText(/Recto-verso : retourner sur les bords courts/),
    ).toBeVisible();
  }
  await expect
    .poll(() => printPage.evaluate(() => window.__printCalls || 0))
    .toBeGreaterThan(0);
  await printPage.pdf({
    path: `tmp/qa/${prefix}-print.pdf`,
    preferCSSPageSize: true,
    printBackground: false,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  assert.deepEqual(errors, []);
  console.log(
    `PASS (${prefix}): legacy/default settings, 0/0.5/1 mm persistence, safe gutter, preview, ZIP + split PDFs, actual print route, no CSS backgrounds required, mobile.${duplex ? " 1200 ppp (2787 x 4063), original back, long/short edge, last partial sheet, reload persistence." : ""}`,
  );
} finally {
  await browser?.close();
  server.kill();
}
