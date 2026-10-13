import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
// Isolated test instance only: never write into the personal library on :3000.
const base = "http://localhost:3001";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1080 },
});
const page = await context.newPage(),
  errors = [];
page.setDefaultTimeout(20000);
page.on("pageerror", (e) => errors.push(e.message));
await mkdir("tmp/qa", { recursive: true });
try {
  await page.goto(base);
  await expect(
    page.getByText("Enregistré sur cet appareil", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Mes decks", exact: true }).click();
  await page
    .getByLabel("Nom du nouveau deck")
    .fill(`Catalogue QA ${Date.now()}`);
  await page
    .getByRole("button", { name: "Créer un deck", exact: true })
    .click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByLabel("Rechercher une carte")).toHaveValue("");
  console.log("PASS: deck de test créé");
  for (const [query, total, card] of [
    ["Kewl Tune", 14, "Rotatif du Son Kewl"],
    ["angetelite", 7, "Destrier Angetélité"],
    ["Nemleria", 9, "Nemleria Rêveuse"],
    ["Vaalmonica", 16, "Angello Vaalmonica"],
  ]) {
    await page.getByLabel("Rechercher une carte").fill(query);
    await expect(page.locator(".result-count")).toHaveText(
      /^\d+ cartes trouvées$/,
      { timeout: 90000 },
    );
    const found = Number((await page.locator(".result-count").innerText()).match(/\d+/)[0]);
    assert.ok(found >= total, `${query} : ${found} résultats, au moins ${total} attendus`);
    await page
      .getByRole("button", { name: `Ajouter ${card} au deck`, exact: true })
      .click();
    console.log(`PASS: ${query} → ${found} résultats, ajout de ${card}`);
  }
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({
    timeout: 120000,
  });
  await expect(page.locator(".card-visual>img")).toHaveCount(4);
  await expect(
    page.getByText("Enregistré sur cet appareil", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await page.screenshot({ path: "tmp/qa/catalog-ui.png", fullPage: true });
  const pictures = await page
    .locator(".card-visual>img")
    .evaluateAll((images) =>
      Promise.all(
        images.map(async (img) => {
          const bytes = await (await fetch(img.src)).blob();
          return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(bytes);
          });
        }),
      ),
    );
  for (let i = 0; i < pictures.length; i++)
    await writeFile(
      `tmp/qa/catalog-card-${i + 1}.png`,
      Buffer.from(pictures[i].split(",")[1], "base64"),
    );
  const before = await (await page.request.get(base + "/api/decks")).json();
  await page
    .getByRole("button", { name: "Actualiser le catalogue", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Actualiser le catalogue", exact: true }),
  ).toBeEnabled({ timeout: 120000 });
  const after = await (await page.request.get(base + "/api/decks")).json();
  assert.deepEqual(
    after,
    before,
    "Une actualisation ne doit jamais modifier la bibliothèque",
  );
  await page.reload();
  await expect(page.locator(".deck-card")).toHaveCount(4, { timeout: 15000 });
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({
    timeout: 90000,
  });
  // Single digit card names and independent English-name lookup must work too.
  await page.getByLabel("Rechercher une carte").fill("7");
  await expect(
    page
      .locator(".result")
      .filter({ has: page.getByRole("heading", { name: "7", exact: true }) }),
  ).toHaveCount(1, { timeout: 30000 });
  await page.getByLabel("Rechercher une carte").fill("Angelechy Destrier");
  await expect(page.locator(".result h3")).toHaveText(["Destrier Angetélité"], {
    timeout: 30000,
  });
  assert.deepEqual(errors, []);
  console.log(
    "PASS: quatre rendus français, actualisation manuelle, decks inchangés, rechargement, nom anglais, nom à un chiffre, aucune erreur JavaScript.",
  );
} catch (e) {
  await page.screenshot({ path: "tmp/qa/catalog-error.png", fullPage: true });
  console.error((await page.locator("body").innerText()).slice(0, 6000));
  throw e;
} finally {
  await browser.close();
}
