// Cutting-machine export scenario. Own isolated server on port 3022.
import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";

const directory = await mkdtemp(path.resolve("tmp/cut-"));
const server = spawn(process.execPath, ["server/index.mjs", "--production"], {
  env: { ...process.env, PORT: "3022", ATELIER_DATA_DIR: path.join(directory, "decks"), ATELIER_NO_BROWSER: "1", ATELIER_NO_IDLE_EXIT: "1" },
  windowsHide: true,
  stdio: "ignore",
});
let browser;
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch("http://127.0.0.1:3022/api/health")).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
  await context.addInitScript(() => delete window.showSaveFilePicker);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:3022");
  await page.getByRole("button", { name: "Essayer avec un deck découverte" }).click();
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({ timeout: 120000 });
  const zipOf = async (machine) => {
    await page.getByRole("button", { name: "Fichiers pour machine de découpe…" }).click();
    const dialog = page.getByRole("dialog", { name: "Fichiers pour machine de découpe" });
    await dialog.locator(`input[value="${machine}"]`).check();
    const download = page.waitForEvent("download", { timeout: 180000 });
    await dialog.getByRole("button", { name: /^Créer le ZIP/ }).click();
    return JSZip.loadAsync(await readFile(await (await download).path()));
  };
  const silhouette = await zipOf("silhouette");
  assert.deepEqual(Object.keys(silhouette.files).sort(), ["LISEZ-MOI.txt", "decoupe-9-cartes.dxf", "decoupe-9-cartes.svg", "planches-silhouette.pdf"]);
  const pdf = await PDFDocument.load(await silhouette.file("planches-silhouette.pdf").async("uint8array"));
  assert.equal(pdf.getPageCount(), 1);
  assert.match(await silhouette.file("LISEZ-MOI.txt").async("string"), /Type 1/);
  assert.equal(((await silhouette.file("decoupe-9-cartes.svg").async("string")).match(/<rect /g) || []).length, 9);
  console.log("PASS: ZIP Silhouette : PDF à repères, tracés DXF et SVG, guide");
  const cricut = await zipOf("cricut");
  const pngs = Object.keys(cricut.files).filter((n) => n.startsWith("cartes/") && n.endsWith(".png"));
  assert.equal(pngs.length, 9);
  assert.ok(pngs.every((n) => / - 1x - /.test(n)));
  const bytes = await cricut.file(pngs[0]).async("uint8array");
  const alpha = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    return [ctx.getImageData(0, 0, 1, 1).data[3], ctx.getImageData(bitmap.width >> 1, bitmap.height >> 1, 1, 1).data[3]];
  }, [...bytes]);
  assert.deepEqual(alpha, [0, 255], "coin transparent, centre opaque");
  console.log("PASS: ZIP Cricut : 9 PNG aux coins arrondis transparents, quantités dans le nom");
  assert.deepEqual(errors, []);
  console.log("PASS: fichiers pour machine de découpe, aucune erreur JavaScript.");
} finally {
  await browser?.close();
  server.kill();
}
