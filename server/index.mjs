import express from "express";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCatalog } from "./catalog.mjs";
import { deckLibrary } from "./library.mjs";
import { createPrintDocument } from "../src/print.mjs";
import { CARD_BACK_KEY, CARD_BACK_URL } from "../src/domain.mjs";
import { openBrowser } from "./browser.mjs";
import { artworkSources } from './artwork-sources.mjs';
import { importDeckLink } from './deck-links.mjs';
import { resolveDeck } from './deck-resolve.mjs';
import { refreshDeckTexts } from './deck-refresh.mjs';
import { createBanlist } from './banlist.mjs';
import { codeFingerprint, idleShutdown } from './lifecycle.mjs';
import { normalizeFilters, hasFilters } from './catalog-merge.mjs';
import { preferencesStore } from './preferences.mjs';
import { createDeckSearch } from './deck-search.mjs';
import { lanAccess } from './lan.mjs';
import { projectedBanlist } from '../src/deck-restrictions.mjs';
import { deckBackups, cacheCleanup, markUsed } from './maintenance.mjs';
import { spawn } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cache = path.join(root, ".cache");
await mkdir(path.join(cache, "images"), { recursive: true });
const alternativeArt = artworkSources({directory:path.join(cache,'artwork-sources')});
const banlist=createBanlist({cache});
const production = process.argv.includes("--production");
const build = await codeFingerprint(root);
// Unattended servers stop after 30 minutes without any open window.
const idle = production && process.env.ATELIER_NO_IDLE_EXIT !== "1"
  ? idleShutdown({ timeout: 30 * 60000, exit: () => process.exit(0) })
  : null;
const app = express();
app.disable("x-powered-by");
const lan = lanAccess({ app });
app.use(lan.middleware);
app.use((req, res, next) => {
  // Phone requests were authenticated and restricted by the LAN middleware.
  if (req.lan) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    return next();
  }
  const hostname = (req.headers.host || "").split(":")[0];
  if (!["localhost", "127.0.0.1", "["].includes(hostname))
    return res.status(403).json({ error: "Accès local uniquement." });
  res.setHeader("X-Content-Type-Options", "nosniff");
  // The launcher's health probe must not keep an unattended server alive.
  if (req.path !== "/api/health") idle?.touch();
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.origin;
    if (origin && origin !== `http://${req.headers.host}`)
      return res.status(403).json({ error: "Origine non autorisée." });
    if (!req.is("application/json"))
      return res.status(415).json({ error: "Format JSON requis." });
  }
  next();
});
app.use(express.json({ limit: "150mb" }));
const dataDir = process.env.ATELIER_DATA_DIR || path.join(root, ".local", "decks");
const library = deckLibrary(dataDir);
const backups = deckBackups({ library, directory: path.join(path.dirname(dataDir), "backups") });
// Isolated test libraries must never decide which images of the real cache are unused.
const cleanup = process.env.ATELIER_DATA_DIR ? null : cacheCleanup({ library, cache });
function maintenance() {
  backups.run().catch((e) => console.error("Sauvegarde des decks impossible :", e.message));
  cleanup?.run().then(
    (r) => r.removed && console.log(`Cache : ${r.removed} fichier(s) inutilisé(s) supprimé(s).`),
    (e) => console.error("Nettoyage du cache impossible :", e.message),
  );
}
setTimeout(maintenance, 15000).unref();
setInterval(maintenance, 6 * 3600000).unref();
app.get("/api/backups", async (_req, res) =>
  res.set("Cache-Control", "no-store").json({ backups: await backups.list() }),
);
app.post("/api/backups/run", async (_req, res) => res.json(await backups.run(true)));
app.post("/api/backups/open", async (_req, res) => {
  await mkdir(backups.directory, { recursive: true });
  spawn("explorer.exe", [backups.directory], { detached: true, stdio: "ignore" }).unref();
  res.json({ opened: true });
});
const preferences = preferencesStore(path.join(path.dirname(dataDir), "preferences.json"));
app.get("/api/preferences", async (_req, res) => res.set("Cache-Control", "no-store").json(await preferences.read()));
app.put("/api/preferences", async (req, res) => res.json(await preferences.update(req.body)));
// ATELIER_TEST_LEGACY simulates a pre-update server for desktop/test-launcher.ps1.
const legacy = process.env.ATELIER_TEST_LEGACY === "1";
// Phone access: started and stopped from the PC only (local requests).
app.get("/api/lan", (_req, res) => res.set("Cache-Control", "no-store").json(lan.status()));
app.post("/api/lan", async (req, res) => res.json(req.body.enabled ? await lan.start() : await lan.stop()));
app.post("/api/shutdown", (_req, res, next) => {
  if (legacy) return next();
  res.json({ stopping: true });
  // Let the response and any queued deck write finish before exiting.
  setTimeout(() => process.exit(0), 300);
});
app.get("/api/decks", async (_req, res) => res.json(await library.list()));
app.post('/api/decks/import', async (req,res)=>res.status(201).json(await library.importMany(req.body.decks)));
app.post('/api/deck-link', async (req,res)=>res.json(await importDeckLink(req.body.url)));
app.post('/api/deck-resolve', async (req,res)=>res.json(await resolveDeck(req.body,catalog)));
app.post('/api/deck-refresh',async(req,res)=>res.json(await refreshDeckTexts(req.body.entries,catalog)));
app.get('/api/banlist',async(_req,res)=>res.set('Cache-Control','no-store').json(await banlist.get()));
app.post('/api/banlist/refresh',async(_req,res)=>res.set('Cache-Control','no-store').json(await banlist.get(true)));
app.get("/api/decks/:id", async (req, res) =>
  res.json(await library.read(req.params.id)),
);
app.post("/api/decks", async (req, res) =>
  res.status(201).json(await library.write(null, req.body)),
);
app.put("/api/decks/:id", async (req, res) =>
  res.json(await library.write(req.params.id, req.body, req.body.revision)),
);
app.delete("/api/decks/:id", async (req, res) =>
  res.json(await library.remove(req.params.id, req.body.revision)),
);
const printJobs = new Map();
app.post("/api/print-jobs", async (req, res) => {
  const { entries, images, settings, sheets } = req.body;
  if (
    !Array.isArray(images) ||
    images.length > 180 ||
    !Array.isArray(entries) ||
    entries.length > 180
  )
    throw new Error("Planche invalide.");
  const map = new Map(images.map((i) => [i.key, { url: i.url }]));
  // One local asset, not a multi-megabyte data URI repeated for every back.
  map.set(CARD_BACK_KEY, { url: CARD_BACK_URL });
  if (sheets != null && (!Array.isArray(sheets) || sheets.length > 40 || !sheets.every((n) => Number.isInteger(n) && n >= 0 && n < 40)))
    throw new Error("Sélection de planches invalide.");
  const html = createPrintDocument(entries, map, settings, true, sheets);
  const id = crypto.randomUUID();
  const cutoff = Date.now() - 3600000;
  for (const [key, job] of printJobs)
    if (job.time < cutoff) printJobs.delete(key);
  while (printJobs.size >= 3) printJobs.delete(printJobs.keys().next().value);
  printJobs.set(id, { html, time: Date.now() });
  const url = `http://localhost:${port}/print/${id}`;
  let opened = false,
    warning = "";
  try {
    opened = await openBrowser(url);
  } catch (e) {
    warning = e.message;
  }
  res.json({ url, opened, warning });
});
app.get("/print/:id", (req, res) => {
  const job = printJobs.get(req.params.id);
  if (!job || Date.now() - job.time > 3600000)
    return res
      .status(404)
      .type("text")
      .send("Cette planche a expiré. Relancez Imprimer dans Atelier Proxy.");
  res.set("Cache-Control", "no-store").type("html").send(job.html);
});
const catalog = createCatalog({ cache });
const deckSearch = createDeckSearch({
  cache,
  catalog,
  banlist: () => banlist.get(),
  // "next": official upcoming list, or the announced changes noted by the user.
  projected: async () => {
    const current = await banlist.get();
    return projectedBanlist(current, (await preferences.read()).anticipated) || current;
  },
});
app.get("/api/deck-search", async (req, res) => {
  const cursor = Math.max(0, Math.min(5000, Math.trunc(Number(req.query.cursor) || 0)));
  res.set("Cache-Control", "no-store").json(await deckSearch.search(String(req.query.source || ""), req.query, cursor));
});
app.get("/api/archetypes/all", async (_req, res) => res.set("Cache-Control", "no-store").json(await deckSearch.allArchetypes()));
app.get("/api/archetypes", async (req, res) =>
  res.set("Cache-Control", "no-store").json(await deckSearch.archetypes(String(req.query.q || "").slice(0, 60))),
);
async function atomicWrite(file, bytes) {
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  await writeFile(temp, bytes);
  await rename(temp, file);
}
app.get("/api/health", async (_req, res) =>
  res.set("Cache-Control", "no-store").json({
    ok: true,
    app: "atelier-proxy",
    version: 2,
    build: legacy ? undefined : build,
    // True when the files on disk changed since this server started.
    stale: process.env.ATELIER_TEST_STALE === "1" || (await codeFingerprint(root)) !== build,
    catalog: catalog.status().state,
  }),
);
app.get("/api/catalog/status", async (_req, res) => {
  try {
    await catalog.get();
  } catch {
    /* Status still explains the failure. */
  }
  res.set("Cache-Control", "no-store").json(catalog.status());
});
app.post("/api/catalog/refresh", async (_req, res) => {
  await catalog.refresh(true);
  res.set("Cache-Control", "no-store").json(catalog.status());
});
app.get('/api/cards/autocomplete',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const query=String(req.query.q||'').trim().slice(0,150);
  if(query.length<2)return res.json({data:[],approximate:false});
  res.json(await catalog.autocomplete(query));
});
app.get("/api/cards", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.query.ids) {
    const ids = String(req.query.ids).split(",").slice(0, 200).map(Number);
    return res.json(await catalog.ids(ids));
  }
  const query = String(req.query.q || "")
    .trim()
    .slice(0, 150);
  const filters = normalizeFilters(req.query);
  if ((!query && !hasFilters(filters)) || (query && query.length < 2 && !/^\d$/.test(query)))
    return res.json({ data: [], total: 0, catalog: catalog.status() });
  const offset = Math.max(0, Math.trunc(Number(req.query.offset) || 0));
  res.json(await catalog.search(query, offset, filters));
});
app.get("/api/card-names", async (req, res) => {
  const ids = String(req.query.ids || "").split(",").slice(0, 300).map(Number).filter((n) => Number.isSafeInteger(n) && n > 0);
  res.set("Cache-Control", "no-store").json(await catalog.names(ids));
});
app.get('/api/text-sources/:id',async(req,res)=>{
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<1||id>99999999)return res.status(400).json({error:'Identifiant invalide.'});
  res.set('Cache-Control','no-store').json(await catalog.textSources(id));
});
// One outbound image at a time, at most four per second. Successful images persist on disk.
let imageQueue = Promise.resolve();
const pendingImages = new Map();
async function imageBytes(id, kind) {
  const key = `${kind}-${id}`;
  const file = path.join(cache, "images", `${key}.jpg`);
  try {
    const bytes = await readFile(file);
    markUsed(file);
    return bytes;
  } catch {}
  if (pendingImages.has(key)) return pendingImages.get(key);
  const promise = imageQueue.then(async () => {
    const response = await fetch(
      `https://images.ygoprodeck.com/images/${kind === "art" ? "cards_cropped" : "cards"}/${id}.jpg`,
      { signal: AbortSignal.timeout(30000) },
    );
    if (!response.ok)
      throw new Error(
        `Illustration indisponible (${response.status}). Réessayez.`,
      );
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8)
      throw new Error("Image reçue invalide.");
    await atomicWrite(file, bytes);
    return bytes;
  });
  imageQueue = promise
    .catch(() => {})
    .then(() => new Promise((r) => setTimeout(r, 250)));
  pendingImages.set(key, promise);
  try {
    return await promise;
  } finally {
    pendingImages.delete(key);
  }
}
app.get("/api/images/:id", async (req, res) => {
  if (!/^\d{1,12}$/.test(req.params.id))
    return res.status(400).json({ error: "Identifiant invalide." });
  const kind = req.query.kind === "card" ? "card" : "art";
  const bytes = await imageBytes(req.params.id, kind);
  res
    .set("Cache-Control", "public, max-age=31536000, immutable")
    .type("jpg")
    .send(bytes);
});
app.get('/api/artwork/:id', async (req,res) => {
  if (!/^\d{1,12}$/.test(req.params.id)) return res.status(400).json({error:'Identifiant invalide.'});
  const card = (await catalog.ids([Number(req.params.id)])).data[0];
  if (!card) return res.status(404).json({error:'Carte inconnue.'});
  const result = await alternativeArt.discover(card);
  res.set('Cache-Control','no-store').json({...result, candidates:result.candidates.map(c=>({...c, url:`/api/artwork/${card.id}/${c.id}`}))});
});
app.get('/api/artwork/:id/:image', async (req,res) => {
  if (!/^\d{1,12}$/.test(req.params.id) || !/^[a-f0-9]{64}$/.test(req.params.image)) return res.status(400).json({error:'Identifiant invalide.'});
  const card = (await catalog.ids([Number(req.params.id)])).data[0];
  if (!card) return res.status(404).json({error:'Carte inconnue.'});
  const bytes = await alternativeArt.image(card,req.params.image);
  res.set('Cache-Control','public, max-age=604800').type(bytes[0]===0xff?'jpg':'png').send(bytes);
});
app.use("/api", (_req, res) =>
  res.status(404).json({ error: "Route inconnue." }),
);
if (production) {
  app.use(express.static(path.join(root, "dist")));
  app.get("/{*path}", (_req, res) =>
    res.sendFile(path.join(root, "dist", "index.html")),
  );
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root,
    server: { middlewareMode: true, hmr: { port: 24678 } },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
app.use((error, _req, res, _next) => {
  console.error(error.message);
  res.status(error.status || 502).json({
    error: error.message || "Le service est temporairement indisponible.",
  });
});
const port = Number(process.env.PORT || 3000);
app.listen(port, "127.0.0.1", (error) => {
  // Express 5 sends bind failures to this callback too. Never report a
  // successful startup when the port is occupied or access is denied.
  if (error) {
    console.error(
      `Démarrage impossible sur le port ${port} : ${error.code || error.message}`,
    );
    process.exitCode = 1;
    return;
  }
  console.log(`Atelier Proxy : http://localhost:${port}`);
});
