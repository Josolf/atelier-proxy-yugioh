// Génère les icônes de l'application à partir de public/favicon.svg :
// PNG pour le navigateur et la fenêtre d'application, ICO multi-tailles pour le
// raccourci Windows. Rendu par Chrome ou Edge (Playwright).
// Usage : node scripts/build-icons.mjs
import { chromium } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const svg = await readFile(path.join(root, "public", "favicon.svg"), "utf8");
const PNG = { "icon-192.png": 192, "icon-512.png": 512, "apple-touch-icon.png": 180 };
const ICO = [16, 24, 32, 48, 64, 128, 256];

async function launch() {
  for (const channel of ["chrome", "msedge"]) {
    try {
      return await chromium.launch({ channel, headless: true });
    } catch {
      /* navigateur suivant */
    }
  }
  throw Error("Chrome ou Edge est nécessaire pour générer les icônes.");
}

const browser = await launch();
const render = async (size) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  return png;
};
try {
  for (const [file, size] of Object.entries(PNG)) await writeFile(path.join(root, "public", file), await render(size));
  // ICO avec images PNG (Windows Vista et suivants).
  const images = [];
  for (const size of ICO) images.push({ size, data: await render(size) });
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, entry);
    header.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    header.writeUInt16LE(1, entry + 4); // plans
    header.writeUInt16LE(32, entry + 6); // bits par pixel
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  const ico = Buffer.concat([header, ...images.map((i) => i.data)]);
  await writeFile(path.join(root, "desktop", "atelier.ico"), ico);
  await writeFile(path.join(root, "public", "favicon.ico"), ico);
  console.log(`Icônes générées : ${Object.keys(PNG).join(", ")}, favicon.ico et desktop/atelier.ico (${ICO.join(", ")} px).`);
} finally {
  await browser.close();
}
