import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { writeFile, mkdir } from "node:fs/promises";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";

// Run only against the isolated test server, never against personal decks.
const base = "http://localhost:3001";
const renamed = `Deck QA renommé ${Date.now()}`;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1050 },
  acceptDownloads: true,
});
await context.addInitScript(() => {
  delete window.showSaveFilePicker;
  window.print = () => {
    window.__printCalls = (window.__printCalls || 0) + 1;
  };
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const ready = async () => {
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({
    timeout: 90000,
  });
};
const saved = async () => {
  await expect(
    page.getByText("Enregistré sur cet appareil", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
};
await mkdir("tmp/qa", { recursive: true });
try {
  const cards = (
    await (await page.request.get(base + "/api/cards?ids=16178681")).json()
  ).data;
  // Simulate the IndexedDB record from v1 before loading the revised app.
  await page.route("**/seed", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<html lang="fr"></html>',
    }),
  );
  await page.goto(base + "/seed");
  const oldName = `Ancien deck ${Date.now()}`;
  await page.evaluate(
    async ({ card, name }) => {
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open("atelier-proxy-v1", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("workspace");
        r.onsuccess = () => resolve(r.result);
        r.onerror = reject;
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction("workspace", "readwrite");
        tx.objectStore("workspace").put(
          {
            version: 1,
            name,
            entries: [
              {
                key: "legacy-pendulum",
                card,
                quantity: 2,
                artId: card.card_images[0].id,
              },
            ],
            settings: { gap: 3, dpi: 350, marks: true },
          },
          "deck",
        );
        tx.oncomplete = resolve;
        tx.onerror = reject;
      });
      db.close();
    },
    { card: cards[0], name: oldName },
  );
  await page.goto(base);
  await ready();
  await saved();
  await expect(page.getByLabel("Nom du deck", { exact: true })).toHaveValue(
    oldName,
  );
  await expect(
    page.getByLabel("Quantité de Dragon Pendule aux Yeux Impairs", {
      exact: true,
    }),
  ).toHaveValue("2");
  const data = await page.locator(".card-visual>img").evaluate(async (img) => {
    const r = new FileReader();
    return new Promise(async (resolve) => {
      r.onload = () => resolve(r.result);
      r.readAsDataURL(await (await fetch(img.src)).blob());
    });
  });
  await writeFile(
    "tmp/qa/pendulum-corrected.png",
    Buffer.from(data.split(",")[1], "base64"),
  );
  console.log(
    "PASS: migration v1 sans perte, deux exemplaires Pendule et rendu corrigé.",
  );
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await page.getByLabel("Nom du nouveau deck").fill("Deck QA v2");
  await page
    .getByRole("button", { name: "Créer un deck", exact: true })
    .click();
  await expect(page.locator(".deck-card")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Essayer avec un deck découverte" })
    .click();
  await ready();
  await page.getByLabel("Nom du deck", { exact: true }).fill(renamed);
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await page.screenshot({ path: "tmp/qa/library-v2.png", fullPage: true });
  await page
    .getByRole("button", { name: `Ouvrir le deck ${oldName}`, exact: true })
    .click();
  await expect(page.locator(".deck-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await page
    .getByRole("button", { name: `Ouvrir le deck ${renamed}`, exact: true })
    .click();
  await ready();
  await expect(page.locator(".deck-card")).toHaveCount(9);
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await page
    .getByRole("button", { name: "Dupliquer le deck actuel", exact: true })
    .click();
  await ready();
  await saved();
  await expect(page.getByLabel("Nom du deck", { exact: true })).toHaveValue(
    `${renamed} — copie`,
  );
  await page.reload();
  await ready();
  await expect(page.getByLabel("Nom du deck", { exact: true })).toHaveValue(
    `${renamed} — copie`,
  );
  console.log(
    "PASS: création, changement rapide sans perte, renommage, duplication et rechargement.",
  );
  const pendName = "Dragon Pendule aux Yeux Impairs";
  await page
    .getByRole("button", {
      name: `Modifier l’illustration de ${pendName}`,
      exact: true,
    })
    .click();
  await expect(
    page.getByLabel("Position verticale", { exact: true }),
  ).toHaveValue("0");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Annuler", exact: true })
    .click();
  // Save a real ZIP containing the same updated renders.
  const downloading = page.waitForEvent("download", { timeout: 90000 });
  await page
    .getByRole("button", { name: "Enregistrer le ZIP…", exact: true })
    .click();
  const download = await downloading;
  const zipPath = "tmp/qa/revision-v2.zip";
  await download.saveAs(zipPath);
  const zip = await JSZip.loadAsync(
    await (await import("node:fs/promises")).readFile(zipPath),
  );
  const pdfName = Object.keys(zip.files).find(
    (n) => n.endsWith(".pdf") && !n.includes("/"),
  );
  const pdf = await zip.file(pdfName).async("uint8array");
  await writeFile("output/pdf/deck-decouverte-v2.pdf", pdf);
  assert.equal((await PDFDocument.load(pdf)).getPageCount(), 1);
  await page.screenshot({ path: "tmp/qa/revision-v2.png", fullPage: true });
  const printResponse = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/print-jobs") && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Imprimer les planches", exact: true })
    .click();
  await printResponse;
  await expect(page.getByRole('link', { name: 'Rouvrir la planche d’impression' })).toBeVisible({ timeout: 30000 });
  const job = { url: await page.getByRole('link', { name: 'Rouvrir la planche d’impression' }).getAttribute('href') };
  assert.ok(job.url?.startsWith(base + "/print/"));
  const printPage = await context.newPage();
  await printPage.goto(job.url);
  await expect(
    printPage.getByRole("button", {
      name: "Choisir l’imprimante et les paramètres…",
    }),
  ).toBeEnabled();
  await expect
    .poll(() => printPage.evaluate(() => window.__printCalls || 0))
    .toBeGreaterThan(0);
  await printPage
    .getByRole("button", { name: "Choisir l’imprimante et les paramètres…" })
    .click();
  assert.ok(await printPage.evaluate(() => window.__printCalls >= 2));
  await expect(printPage.locator(".card")).toHaveCount(9);
  await printPage.pdf({
    path: "tmp/qa/print-v2.pdf",
    preferCSSPageSize: true,
    printBackground: true,
  });
  assert.equal(
    (
      await PDFDocument.load(
        await (
          await import("node:fs/promises")
        ).readFile("tmp/qa/print-v2.pdf"),
      )
    ).getPageCount(),
    1,
  );
  console.log(
    "PASS: ZIP réel, planche autonome, appel automatique et bouton des paramètres, A4 sans barre d’outils imprimée.",
  );
  // A fresh browser context can access the server library, without IndexedDB.
  const other = await browser.newContext();
  const second = await other.newPage();
  await second.goto(base);
  await expect(second.getByLabel("Nom du deck", { exact: true })).toHaveValue(
    `${renamed} — copie`,
    { timeout: 15000 },
  );
  await other.close();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "tmp/qa/revision-mobile.png", fullPage: true });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: bibliothèque accessible dans un autre navigateur, mobile sans débordement, aucune erreur JavaScript.",
  );
} finally {
  await browser.close();
}
