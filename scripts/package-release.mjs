// Construit la version portable Windows publiée dans les Releases GitHub :
// Node.js officiel (vérifié par SHA-256), dépendances de production, application
// compilée et ressources de rendu, dans un ZIP prêt à l'emploi. L'utilisateur
// n'a qu'à décompresser puis double-cliquer sur « Atelier Proxy.cmd ».
// Usage : npm run build && npm run release   (Windows ; résultat dans tmp/release)
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile, copyFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { version } = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const node = process.env.ATELIER_NODE_VERSION || process.version;
const name = `Atelier-Proxy-${version}-windows-x64`;
const out = path.join(root, "tmp", "release");
const stage = path.join(out, name);
const zip = path.join(out, `${name}.zip`);
// bsdtar de Windows (crée des ZIP) ; celui de Git Bash ne sait pas le faire.
const tar = process.platform === "win32" ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "tar";
// npm lui-même, exécuté par ce Node (évite le passage par un shell).
const npmCli = process.env.npm_execpath || path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");

if (!existsSync(path.join(root, "dist", "index.html")) || !existsSync(path.join(root, "dist", "asset", "card-back-tcg.png")))
  throw Error("Compilez d'abord l'application : npm run build");

async function fetchBytes(url) {
  const response = await fetch(url, { headers: { "User-Agent": "AtelierProxy/1.0 (release build)" } });
  if (!response.ok) throw Error(`${url} : ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

// 1. Node.js portable officiel, vérifié avec SHASUMS256.txt de nodejs.org.
async function nodeRuntime() {
  const file = `node-${node}-win-x64.zip`;
  const cached = path.join(root, ".cache", "node-dist", file);
  const sums = (await fetchBytes(`https://nodejs.org/dist/${node}/SHASUMS256.txt`)).toString("utf8");
  const expected = sums.split("\n").find((l) => l.trim().endsWith(` ${file}`))?.split(/\s+/)[0];
  if (!expected) throw Error(`Empreinte de ${file} introuvable.`);
  let bytes = existsSync(cached) ? await readFile(cached) : null;
  if (!bytes || createHash("sha256").update(bytes).digest("hex") !== expected) {
    console.log(`Téléchargement de Node.js ${node}…`);
    bytes = await fetchBytes(`https://nodejs.org/dist/${node}/${file}`);
    if (createHash("sha256").update(bytes).digest("hex") !== expected) throw Error("Empreinte SHA-256 de Node.js incorrecte.");
    await mkdir(path.dirname(cached), { recursive: true });
    await writeFile(cached, bytes);
  }
  const work = await mkdtemp(path.join(tmpdir(), "atelier-node-"));
  try {
    execFileSync(tar, ["-xf", cached, `node-${node}-win-x64/node.exe`, `node-${node}-win-x64/LICENSE`], { cwd: work });
    await mkdir(path.join(stage, "runtime"), { recursive: true });
    await copyFile(path.join(work, `node-${node}-win-x64`, "node.exe"), path.join(stage, "runtime", "node.exe"));
    await copyFile(path.join(work, `node-${node}-win-x64`, "LICENSE"), path.join(stage, "runtime", "LICENSE-node.txt"));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

// Démarre le serveur d'un dossier d'application et vérifie qu'il sert tout.
async function verify(app) {
  const port = 3019;
  const child = spawn(path.join(app, "runtime", "node.exe"), [path.join(app, "server", "index.mjs"), "--production"], {
    cwd: app,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(port), ATELIER_DATA_DIR: path.join(app, ".local", "decks"), ATELIER_NO_BROWSER: "1" },
  });
  let output = "";
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error(`Démarrage trop long.\n${output}`)), 20000);
      child.once("exit", (code) => (clearTimeout(timer), reject(Error(`Arrêt du serveur (${code}).\n${output}`))));
      child.stderr.on("data", (d) => (output += d));
      child.stdout.on("data", (d) => {
        output += d;
        if (String(d).includes(`http://localhost:${port}`)) (clearTimeout(timer), resolve());
      });
    });
    const base = `http://127.0.0.1:${port}`;
    const health = await (await fetch(`${base}/api/health`)).json();
    if (health.app !== "atelier-proxy" || !health.build) throw Error("Serveur inattendu.");
    if (!(await (await fetch(base)).text()).includes("/assets/index-")) throw Error("Application compilée absente.");
    if (!(await fetch(`${base}/asset/card-back-tcg.png`)).ok) throw Error("Ressources de rendu absentes.");
    if (!Array.isArray(await (await fetch(`${base}/api/decks`)).json())) throw Error("Bibliothèque de decks indisponible.");
  } finally {
    // Attendre la fin du processus : Windows verrouille son dossier tant qu'il tourne.
    if (child.exitCode === null) await new Promise((resolve) => (child.once("exit", resolve), child.kill()));
  }
}

await rm(stage, { recursive: true, force: true });
await rm(zip, { force: true });
await mkdir(stage, { recursive: true });

// 2. Application : code serveur, modules partagés, version compilée, lanceur.
console.log("Copie de l'application…");
for (const dir of ["dist", "server", "data"]) await cp(path.join(root, dir), path.join(stage, dir), { recursive: true });
await mkdir(path.join(stage, "src"));
for (const file of await readdir(path.join(root, "src")))
  if (/\.(mjs|js)$/.test(file)) await copyFile(path.join(root, "src", file), path.join(stage, "src", file));
await mkdir(path.join(stage, "desktop"));
for (const file of ["launcher.mjs", "install-shortcut.ps1", "atelier.ico"])
  await copyFile(path.join(root, "desktop", file), path.join(stage, "desktop", file));
for (const file of ["Atelier Proxy.cmd", "Demarrer portable.cmd", "Ajouter au menu Demarrer.cmd", "package.json", "package-lock.json", "LICENSE", "README.md"])
  await copyFile(path.join(root, file), path.join(stage, file));
await copyFile(path.join(root, "LIRE-MOI-portable.txt"), path.join(stage, "LIRE-MOI.txt"));

// 3. Dépendances de production uniquement, sans scripts d'installation.
console.log("Installation des dépendances de production…");
execFileSync(process.execPath, [npmCli, "ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"], {
  cwd: stage,
  stdio: "inherit",
});

// 4. Node.js portable.
await nodeRuntime();

// 5. Archive, puis vérification du ZIP réellement produit, une fois décompressé.
console.log("Création du ZIP…");
execFileSync(tar, ["-a", "-cf", zip, name], { cwd: out });
const check = await mkdtemp(path.join(tmpdir(), "atelier-release-"));
try {
  execFileSync(tar, ["-xf", zip], { cwd: check });
  await verify(path.join(check, name));
} finally {
  await rm(check, { recursive: true, force: true });
}
const bytes = await readFile(zip);
const sha = createHash("sha256").update(bytes).digest("hex");
await writeFile(`${zip}.sha256`, `${sha}  ${path.basename(zip)}\n`);
console.log(`PASS : ${path.relative(root, zip)} (${((await stat(zip)).size / 1e6).toFixed(0)} Mo, Node.js ${node})`);
console.log(`SHA-256 : ${sha}`);
