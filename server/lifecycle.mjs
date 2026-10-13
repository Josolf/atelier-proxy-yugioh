import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

// Fingerprint of the code a running server executes. The launcher compares the
// value captured at startup with the files on disk: after an update it restarts
// the server instead of reusing an instance still running the previous code.
export async function codeFingerprint(root) {
  const files = [];
  for (const dir of ["server", "src"])
    for (const name of await readdir(path.join(root, dir)))
      if (/\.(mjs|js)$/.test(name)) files.push(path.join(dir, name));
  files.push(path.join("dist", "index.html"), "package.json");
  const hash = createHash("sha256");
  for (const file of files.sort()) {
    hash.update(file);
    try {
      hash.update(await readFile(path.join(root, file)));
    } catch {
      hash.update("missing");
    }
  }
  return hash.digest("hex").slice(0, 16);
}

// Stops an unattended server. Open windows poll the API every minute, so a long
// silence means no window is open. Several consecutive idle checks are required:
// after the PC wakes from sleep, a window gets time to poll before the exit.
export function idleShutdown({ timeout, interval = 60000, checks = 3, now = Date.now, exit }) {
  let last = now(),
    idle = 0;
  const timer = setInterval(() => {
    idle = now() - last >= timeout ? idle + 1 : 0;
    if (idle >= checks) exit();
  }, interval);
  timer.unref?.();
  return {
    touch() {
      last = now();
      idle = 0;
    },
    stop: () => clearInterval(timer),
  };
}
