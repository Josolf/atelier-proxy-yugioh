// Downloads the rendering resources that are not part of this repository
// (fonts, card templates and icons of YGO Carder, TCG card back) into
// public/asset. They belong to their authors and are fetched from their
// original sources on the user's own machine, at the exact versions tested.
// Usage: npm run setup   (safe to run again: skipped when already complete)
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdtemp, readFile, rm, readdir, rename, mkdir, writeFile, cp } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = path.join(root, "public", "asset");
// YGO Carder by lauqerm (templates: Grezar, 9558able, SlackerMagician, icycatelf).
const YGOCARDER_COMMIT = "e43af1f15cba77bb666770e6fbd09e5bd2d5c363";
const YGOCARDER_ARCHIVE = `https://codeload.github.com/lauqerm/ygocarder/tar.gz/${YGOCARDER_COMMIT}`;
const YGOCARDER_FILES = 666;
// TCG card back, Konami: https://yugipedia.com/wiki/File:Back-EN.png
const CARD_BACK = { url: "https://ms.yugipedia.com/e/e5/Back-EN.png", sha256: "e0de75186fea2be1e45ded233bd6832f662b86161ff277be536237c8a9fe06ac" };
const MARKER = path.join(target, ".atelier-assets.json");

async function count(dir) {
  let n = 0;
  for (const entry of await readdir(dir, { withFileTypes: true }))
    n += entry.isDirectory() ? await count(path.join(dir, entry.name)) : entry.name.startsWith(".atelier") ? 0 : 1;
  return n;
}
async function complete() {
  try {
    const marker = JSON.parse(await readFile(MARKER, "utf8"));
    return marker.commit === YGOCARDER_COMMIT && (await count(target)) >= YGOCARDER_FILES + 1;
  } catch {
    return false;
  }
}
async function download(url, file, label) {
  const response = await fetch(url, { headers: { "User-Agent": "AtelierProxy/1.0 (asset setup)" } });
  if (!response.ok) throw Error(`${label} : téléchargement impossible (${response.status}).`);
  const total = Number(response.headers.get("content-length")) || 0;
  let received = 0, last = 0;
  const body = Readable.fromWeb(response.body);
  body.on("data", (chunk) => {
    received += chunk.length;
    if (received - last > 5e6) {
      last = received;
      process.stdout.write(`\r  ${label} : ${(received / 1e6).toFixed(0)} Mo${total ? ` / ${(total / 1e6).toFixed(0)} Mo` : ""}   `);
    }
  });
  await pipeline(body, createWriteStream(file));
  process.stdout.write(`\r  ${label} : ${(received / 1e6).toFixed(1)} Mo téléchargés.          \n`);
}

if (await complete()) {
  console.log("Ressources déjà installées (public/asset).");
  process.exit(0);
}
console.log("Installation des ressources de rendu des cartes (une seule fois, environ 100 Mo)…");
const work = await mkdtemp(path.join(tmpdir(), "atelier-assets-"));
try {
  const archive = path.join(work, "ygocarder.tar.gz");
  await download(YGOCARDER_ARCHIVE, archive, "YGO Carder");
  console.log("  Décompression…");
  // tar is built into Windows 10/11, macOS and Linux.
  // Relative paths: GNU tar (e.g. Git Bash) would read "C:" as a remote host.
  execFileSync("tar", ["-xzf", path.basename(archive)], { cwd: work, stdio: "inherit" });
  const extracted = (await readdir(work, { withFileTypes: true })).find((e) => e.isDirectory() && e.name.startsWith("ygocarder-"));
  const assets = extracted && path.join(work, extracted.name, "public", "asset");
  if (!assets || (await count(assets)) !== YGOCARDER_FILES) throw Error("Archive YGO Carder inattendue : installation interrompue.");
  await mkdir(path.dirname(target), { recursive: true });
  await rm(target, { recursive: true, force: true });
  try {
    await rename(assets, target);
  } catch {
    await cp(assets, target, { recursive: true }); // another drive than the temp folder
  }
  const back = path.join(target, "card-back-tcg.png");
  await download(CARD_BACK.url, back, "Dos de carte TCG");
  const hash = createHash("sha256").update(await readFile(back)).digest("hex");
  if (hash !== CARD_BACK.sha256) throw Error("Le dos de carte téléchargé ne correspond pas à la version attendue.");
  await writeFile(MARKER, JSON.stringify({ commit: YGOCARDER_COMMIT, cardBack: CARD_BACK.sha256, installedAt: new Date().toISOString() }, null, 2));
  console.log(`Ressources installées : ${await count(target)} fichiers dans public/asset.`);
} catch (error) {
  console.error("\nÉchec : " + error.message);
  console.error("Vérifiez la connexion internet puis relancez : npm run setup");
  process.exitCode = 1;
} finally {
  await rm(work, { recursive: true, force: true });
}
