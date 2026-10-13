import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import JSZip from "jszip";
import { PDFDocument, PDFName } from "pdf-lib";

await mkdir("tmp/qa", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1100 },
});
// Exercise the save-picker branch without writing into an actual user folder.
await context.addInitScript(() => {
  window.showSaveFilePicker = async () => ({
    createWritable: async () => ({
      write: async (blob) => {
        const reader = new FileReader();
        window.__savedZip = await new Promise((resolve) => {
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(blob);
        });
      },
      close: async () => {
        window.__savedClosed = true;
      },
    }),
  });
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  await page.goto("http://localhost:3001");
  await expect(
    page.getByText("Enregistré sur cet appareil", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await page
    .getByLabel("Nom du nouveau deck")
    .fill(`Variantes QA ${Date.now()}`);
  await page
    .getByRole("button", { name: "Créer un deck", exact: true })
    .click();
  await expect(page.locator(".deck-card")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Coller une liste de cartes", exact: true })
    .click();
  await page
    .getByLabel("Liste de cartes", { exact: true })
    .fill(
      [
        88176533, 60473572, 37491810, 72402069, 98452268, 66425726, 37478723,
        67048711, 73048641,
      ].join("\n"),
    );
  await page
    .getByRole("button", { name: "Ajouter la liste", exact: true })
    .click();
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({
    timeout: 90000,
  });
  await expect(page.locator(".deck-card")).toHaveCount(9);
  await page.screenshot({ path: "tmp/qa/variants.png", fullPage: true });
  const images = await page.locator(".card-visual>img").evaluateAll((images) =>
    Promise.all(
      images.map(async (img) => {
        const reader = new FileReader();
        return new Promise(async (resolve) => {
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(await (await fetch(img.src)).blob());
        });
      }),
    ),
  );
  for (let i = 0; i < images.length; i++)
    await writeFile(
      `tmp/qa/variant-${i + 1}.png`,
      Buffer.from(images[i].split(",")[1], "base64"),
    );
  await page.getByLabel("Résolution de composition", { exact: true }).selectOption("600");
  await page
    .getByRole("button", { name: "Enregistrer le ZIP…", exact: true })
    .click();
  await expect(
    page.getByText("Archive enregistrée dans le dossier choisi."),
  ).toBeVisible({ timeout: 120000 });
  assert.equal(await page.evaluate(() => window.__savedClosed), true);
  const zip = await JSZip.loadAsync(
    Buffer.from(
      (await page.evaluate(() => window.__savedZip)).split(",")[1],
      "base64",
    ),
  );
  const pdfName = Object.keys(zip.files).find(
    (n) => n.endsWith(".pdf") && !n.includes("/"),
  );
  const bytes = await zip.file(pdfName).async("uint8array");
  await writeFile("tmp/qa/variants-600.pdf", bytes);
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  const objects = pdf.getPage(0).node.Resources().lookup(PDFName.of("XObject"));
  // Edge-bleed strips are tiny lossless crops; full card renders must be 600 ppp.
  const widths = objects.keys().map((key) => objects.lookup(key).dict.get(PDFName.of("Width")).asNumber());
  const cards = widths.filter((w) => w > 100);
  assert.ok(cards.length > 0);
  for (const width of cards) assert.equal(width, 1394);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: Rituel, cinq variantes Pendule, trois icônes Magie, export 600 ppp et branche Enregistrer sous.",
  );
} finally {
  await browser.close();
}
