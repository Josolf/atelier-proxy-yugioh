// Lanceur de bureau d'Atelier Proxy, exécuté par node.exe (signé par
// l'OpenJS Foundation) : contrairement à un EXE compilé localement et non
// signé, Windows Smart App Control ne le bloque pas.
// Réutilise un serveur à jour, remplace un serveur obsolète, prend le premier
// port libre entre 3000 et 3009, puis ouvre l'application dans Chrome ou Edge.
// Options de test : --diagnose (pas de navigateur, journal dans .cache),
// --test-port=N (ports N à N+2), --self-test (vérifie seulement l'environnement).
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, appendFileSync, openSync, closeSync, statSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const diagnostic = args.includes("--diagnose");
const server = path.join(root, "server", "index.mjs");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = (port) => `http://127.0.0.1:${port}`;

function log(message) {
  if (!diagnostic) return;
  mkdirSync(path.join(root, ".cache"), { recursive: true });
  appendFileSync(path.join(root, ".cache", "launcher-diagnostic.log"), `${new Date().toISOString()} ${message}\n`);
}

// "ours" | "stale" | "free" | "other"
async function probe(port) {
  try {
    const response = await fetch(`${base(port)}/api/health`, { signal: AbortSignal.timeout(3000) });
    const health = await response.json().catch(() => null);
    if (health?.app !== "atelier-proxy" || health.version !== 2) return "other";
    return !health.build || health.stale ? "stale" : "ours";
  } catch (error) {
    return error?.cause?.code === "ECONNREFUSED" ? "free" : "other";
  }
}

// Serveurs antérieurs à /api/shutdown : arrêter seulement le node.exe qui
// exécute le server\index.mjs de ce dossier.
function stopOwnServer(port) {
  try {
    const lines = execFileSync("netstat.exe", ["-ano", "-p", "TCP"], { encoding: "utf8", windowsHide: true }).split("\n");
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 5 || parts[3] !== "LISTENING" || !parts[1].endsWith(`:${port}`)) continue;
      const pid = Number(parts[4]);
      if (!Number.isInteger(pid)) continue;
      const command = execFileSync(
        "powershell.exe",
        ["-NoProfile", "-Command", `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`],
        { encoding: "utf8", windowsHide: true },
      );
      if (/node(\.exe)?/i.test(command) && command.toLowerCase().includes(server.toLowerCase())) {
        log(`Arrêt du serveur obsolète PID=${pid}`);
        process.kill(pid);
      }
    }
  } catch (error) {
    log(`Serveur obsolète non arrêté : ${error.message}`);
  }
}

async function stop(port) {
  try {
    await fetch(`${base(port)}/api/shutdown`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Versions sans /api/shutdown : arrêt du processus ci-dessous.
  }
  for (let i = 0; i < 40; i++) {
    if ((await probe(port)) === "free") return;
    if (i === 8 && process.platform === "win32") stopOwnServer(port);
    await sleep(250);
  }
  throw Error(`Une ancienne version d'Atelier Proxy tourne encore sur le port ${port}. Redémarrez Windows, puis relancez Atelier Proxy. Vos decks sont conservés.`);
}

async function start(port) {
  const env = { ...process.env, PORT: String(port) };
  delete env.ATELIER_DATA_DIR;
  delete env.ATELIER_NO_BROWSER;
  const child = spawn(process.execPath, [server, "--production"], {
    cwd: root,
    env,
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  let exited = null;
  child.once("exit", (code) => (exited = code ?? -1));
  child.once("error", (error) => (exited = error.message));
  child.unref();
  log(`Serveur démarré PID=${child.pid} port=${port}`);
  for (let i = 0; i < 80; i++) {
    if ((await probe(port)) === "ours") return;
    if (exited !== null)
      throw Error(`Le serveur s'est arrêté (${exited}). Lancez Demarrer.cmd pour afficher la cause précise. Vos decks sont conservés.`);
    await sleep(250);
  }
  throw Error("Le serveur met trop de temps à démarrer. Réessayez dans quelques secondes.");
}

async function serve(first, last) {
  for (let port = first; port <= last; port++) {
    const state = await probe(port);
    log(`Port ${port} : ${state}`);
    if (state === "ours") return port;
    if (state === "stale") {
      await stop(port);
      await start(port);
      return port;
    }
    if (state === "free") {
      await start(port);
      return port;
    }
  }
  throw Error(`Les ports ${first} à ${last} sont utilisés par d'autres programmes. Fermez-en un puis relancez Atelier Proxy.`);
}

// Un seul lancement à la fois (double-clic répété sur le raccourci).
async function exclusive(task) {
  const dir = path.join(root, ".cache");
  mkdirSync(dir, { recursive: true });
  const lock = path.join(dir, "launcher.lock");
  let fd = null;
  for (let i = 0; i < 120 && fd === null; i++) {
    try {
      fd = openSync(lock, "wx");
    } catch {
      try {
        if (Date.now() - statSync(lock).mtimeMs > 60000) rmSync(lock, { force: true });
      } catch {
        /* verrou libéré entre-temps */
      }
      await sleep(250);
    }
  }
  if (fd === null) throw Error("Un lancement est déjà en cours. Réessayez dans quelques secondes.");
  try {
    return await task();
  } finally {
    closeSync(fd);
    rmSync(lock, { force: true });
  }
}

function browsers() {
  const pf = process.env.PROGRAMFILES || "C:\\Program Files";
  const pf86 = process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";
  const local = process.env.LOCALAPPDATA || "";
  return [
    path.join(pf, "Google", "Chrome", "Application", "chrome.exe"),
    path.join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
    path.join(local, "Google", "Chrome", "Application", "chrome.exe"),
    path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
  ].filter((file) => existsSync(file));
}

function open(url) {
  const [browser] = browsers();
  const child = browser
    ? spawn(browser, [`--app=${url}`], { detached: true, stdio: "ignore" })
    : spawn("cmd.exe", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
}

try {
  let first = 3000,
    last = 3009;
  const testPort = args.find((a) => a.startsWith("--test-port="));
  if (diagnostic && testPort) {
    const port = Number(testPort.slice(12));
    if (!Number.isInteger(port) || port < 1024 || port > 65533) throw Error("Port de test invalide.");
    // Trois ports pour que les tests couvrent le passage au port suivant.
    first = port;
    last = port + 2;
  }
  if (!existsSync(path.join(root, "dist", "index.html")) || !existsSync(server))
    throw Error("L'application n'est pas compilée ou ses fichiers sont incomplets. Lancez Installer.cmd, ou retéléchargez la version portable.");
  log(`Node : ${process.execPath}`);
  if (args.includes("--self-test")) process.exit(0);
  const port = await exclusive(() => serve(first, last));
  log(`PRÊT : ${base(port)}`);
  if (!diagnostic) open(`http://localhost:${port}`);
  process.exit(0);
} catch (error) {
  log(`ERREUR : ${error.message}`);
  console.error(`\nAtelier Proxy : ${error.message}\n`);
  process.exit(1);
}
