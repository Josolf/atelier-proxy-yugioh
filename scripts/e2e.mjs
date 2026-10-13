import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";

await mkdir("tmp/qa", { recursive: true });
await mkdir("output/pdf", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1050 },
  acceptDownloads: true,
});
await context.addInitScript(() => {
  delete window.showSaveFilePicker;
  window.print = () => {
    window.__printCalled = true;
  };
});
const page = await context.newPage();
const errors = [];
const responses = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400) responses.push(`${r.status()} ${r.url()}`);
});
try {
  await page.goto("http://localhost:3001");
  await expect(
    page.getByText("Enregistré sur cet appareil", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await page
    .getByLabel("Nom du nouveau deck")
    .fill(`Découverte QA ${Date.now()}`);
  await page
    .getByRole("button", { name: "Créer un deck", exact: true })
    .click();
  await expect(page.locator(".deck-card")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Essayer avec un deck découverte" })
    .click();
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({
    timeout: 90000,
  });
  assert.equal(await page.locator(".deck-card").count(), 9);
  const pend = await (
    await page.request.get("http://localhost:3001/api/cards?ids=16178681")
  ).json();
  assert.match(pend.data[0].pend_desc, /Vous pouvez réduire à 0/);
  await page.screenshot({ path: "tmp/qa/cards-final.png", fullPage: true });
  const pictures = await page
    .locator(".card-visual>img")
    .evaluateAll(async (images) =>
      Promise.all(
        images.map(async (img) => ({
          name: img.alt,
          data: await new Promise(async (resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result);
            r.readAsDataURL(await (await fetch(img.src)).blob());
          }),
        })),
      ),
    );
  for (let i = 0; i < pictures.length; i++)
    await writeFile(
      `tmp/qa/final-card-${i + 1}.png`,
      Buffer.from(pictures[i].data.split(",")[1], "base64"),
    );
  console.log("PASS: neuf familles/exemples composés, texte Pendule français.");
  await page.getByRole("button", { name: "Planches A4", exact: true }).click();
  await expect(page.locator(".paper-card")).toHaveCount(9);
  await page.screenshot({ path: "tmp/qa/pages-final.png", fullPage: true });
  const downloadPromise = page.waitForEvent("download", { timeout: 90000 });
  await page
    .getByRole("button", { name: "Enregistrer le ZIP…", exact: true })
    .click();
  const download = await downloadPromise;
  await download.saveAs("tmp/qa/deck-decouverte.zip");
  const zip = await JSZip.loadAsync(
    await readFile("tmp/qa/deck-decouverte.zip"),
  );
  assert.ok(zip.file("Deck découverte.pdf"));
  assert.ok(zip.file("planches/planche-01.pdf"));
  assert.ok(zip.file("deck.json"));
  const pdf = await zip.file("Deck découverte.pdf").async("uint8array");
  await writeFile("tmp/qa/deck-decouverte.pdf", pdf);
  const doc = await PDFDocument.load(pdf);
  assert.equal(doc.getPageCount(), 1);
  const size = doc.getPage(0).getSize();
  assert.ok(Math.abs((size.width * 25.4) / 72 - 210) < 0.001);
  assert.ok(Math.abs((size.height * 25.4) / 72 - 297) < 0.001);
  console.log(
    "PASS: ZIP réel téléchargé, PDF complet et page séparée A4 valides.",
  );
  await page.getByRole("button", { name: "Cartes", exact: true }).click();
  const ash = "Floraison de Cendres et Joyeux Printemps";
  await page
    .getByRole("button", {
      name: `Ajouter un exemplaire de ${ash}`,
      exact: true,
    })
    .click();
  await expect(
    page.getByLabel(`Quantité de ${ash}`, { exact: true }),
  ).toHaveValue("2");
  await page.getByRole("button", { name: "Planches A4", exact: true }).click();
  await page
    .getByRole("button", { name: "Planche suivante", exact: true })
    .click();
  await expect(page.locator(".paper-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Cartes", exact: true }).click();
  await page
    .getByRole("button", {
      name: `Modifier l’illustration de ${ash}`,
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Illustration 2", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Appliquer", exact: true }),
  ).toBeEnabled({ timeout: 30000 });
  await dialog.screenshot({ path: "tmp/qa/editor.png" });
  await dialog.getByRole("button", { name: "Appliquer", exact: true }).click();
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({
    timeout: 30000,
  });
  await page
    .getByRole("button", {
      name: `Modifier l’illustration de ${ash}`,
      exact: true,
    })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Illustration 2", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog
    .locator("input[type=file]")
    .setInputFiles(".cache/images/art-89631139.jpg");
  await expect(
    dialog.getByRole("button", { name: "Appliquer", exact: true }),
  ).toBeEnabled({ timeout: 30000 });
  await expect(
    dialog.getByRole("button", { name: "Illustration 2", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await dialog.getByRole("button", { name: "Annuler", exact: true }).click();
  console.log(
    "PASS: quantités, pagination 9+1, artwork alternatif et import personnel.",
  );
  await page
    .getByRole("combobox", { name: "Rechercher une carte" })
    .fill("FLORAISON DE CENDRES");
  const add = page.getByRole("button", {
    name: `Ajouter ${ash} au deck`,
    exact: true,
  });
  await expect(add).toBeVisible({ timeout: 30000 });
  await add.click();
  await expect(
    page
      .locator(".deck-card")
      .filter({ has: page.getByRole("heading", { name: ash, exact: true }) })
      .first()
      .getByLabel(`Quantité de ${ash}`, { exact: true }),
  ).toHaveValue("2");
  // A different artwork is deliberately retained as another line.
  assert.equal(await page.locator(".deck-card").count(), 10);
  await page
    .getByRole("button", { name: "Coller une liste de cartes", exact: true })
    .click();
  await page
    .getByLabel("Liste de cartes", { exact: true })
    .fill("2x Raigeki\n1x CARTE INEXISTANTE TEST");
  await page
    .getByRole("button", { name: "Ajouter la liste", exact: true })
    .click();
  await expect(page.getByLabel("Liste de cartes", { exact: true })).toHaveValue(
    "1x CARTE INEXISTANTE TEST",
    { timeout: 30000 },
  );
  await expect(page.getByRole("dialog")).toContainText("Aucune carte trouvée");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Annuler", exact: true })
    .click();
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({
    timeout: 30000,
  });
  const beforeReload = await page.locator(".deck-card").count();
  await expect(
    page.getByText("Enregistré sur cet appareil", { exact: true }),
  ).toBeVisible({ timeout: 10000 });
  await page.reload();
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({
    timeout: 60000,
  });
  assert.equal(await page.locator(".deck-card").count(), beforeReload);
  console.log(
    "PASS: recherche française, fusion des listes, erreur explicite et persistance après rechargement.",
  );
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
  const print = await context.newPage();
  await print.goto(job.url);
  await writeFile('tmp/qa/last-print-url.txt', job.url);
  await expect
    .poll(() => print.evaluate(() => window.__printCalled))
    .toBe(true);
  const rects = await print.locator(".card").evaluateAll((cards) =>
    cards.map((c) => {
      const r = c.getBoundingClientRect();
      return { w: r.width, h: r.height };
    }),
  );
  for (const r of rects) {
    assert.ok(Math.abs((r.w * 25.4) / 96 - 59) < 0.02);
    assert.ok(Math.abs((r.h * 25.4) / 96 - 86) < 0.02);
  }
  assert.equal(await print.locator(".sheet").count(), 2);
  const printPage = print;
  await printPage
    .locator("img")
    .evaluateAll((imgs) => Promise.all(imgs.map((i) => i.decode())));
  await printPage.pdf({
    path: "tmp/qa/print-path.pdf",
    preferCSSPageSize: true,
    printBackground: true,
  });
  await printPage.close();
  console.log(
    "PASS: commande d’impression déclenchée sans imprimer physiquement ; dimensions CSS 59 x 86 mm, deux pages.",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "tmp/qa/mobile-final.png", fullPage: true });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(responses, []);
  console.log(
    "PASS: mobile sans débordement, aucune erreur navigateur ni ressource manquante.",
  );
  await writeFile(
    "tmp/qa/e2e-result.json",
    JSON.stringify(
      { success: true, cards: beforeReload, errors, responses },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
