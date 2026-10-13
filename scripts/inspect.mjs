import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
await mkdir("tmp/qa", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.log("PAGE ERROR", e.message);
});
page.on("console", (m) => {
  if (m.type() === "error") console.log("CONSOLE", m.text());
});
page.on("response", (r) => {
  if (r.status() >= 400) console.log("HTTP", r.status(), r.url());
});
await page.goto("http://localhost:3000");
await page.screenshot({ path: "tmp/qa/empty.png", fullPage: true });
console.log("BODY", (await page.locator("body").innerText()).slice(0, 1500));
await page
  .getByRole("button", { name: "Essayer avec un deck découverte" })
  .click();
await page
  .getByText("Toutes les cartes sont composées")
  .waitFor({ timeout: 120000 })
  .catch(async (e) => {
    console.log("RENDER FAILURE", await page.locator("body").innerText());
    throw e;
  });
await page.screenshot({ path: "tmp/qa/cards.png", fullPage: true });
console.log("CARDS", await page.locator(".deck-card").count());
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
    `tmp/qa/card-${i + 1}.png`,
    Buffer.from(pictures[i].data.split(",")[1], "base64"),
  );
console.log(
  "NAMES",
  pictures.map((p) => p.name),
);
await page.getByRole("button", { name: "Planches A4", exact: true }).click();
await page.screenshot({ path: "tmp/qa/pages.png", fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: "tmp/qa/mobile.png", fullPage: true });
console.log(
  "OVERFLOW",
  await page.evaluate(() => ({
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
  })),
);
await writeFile("tmp/qa/errors.json", JSON.stringify(errors));
await browser.close();
