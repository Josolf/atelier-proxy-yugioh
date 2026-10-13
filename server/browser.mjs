import { access } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";

export async function openBrowser(url) {
  // Only callers constructing a loopback app URL may invoke this helper.
  const parsed = new URL(url);
  if (parsed.hostname !== "localhost" || parsed.protocol !== "http:")
    throw new Error("Adresse locale requise.");
  if (process.env.ATELIER_NO_BROWSER === "1") return false;
  const candidates = [
    path.join(
      process.env.PROGRAMFILES || "C:/Program Files",
      "Google/Chrome/Application/chrome.exe",
    ),
    path.join(
      process.env["PROGRAMFILES(X86)"] || "C:/Program Files (x86)",
      "Microsoft/Edge/Application/msedge.exe",
    ),
    path.join(
      process.env.LOCALAPPDATA || "",
      "Google/Chrome/Application/chrome.exe",
    ),
  ];
  for (const exe of candidates) {
    try {
      await access(exe);
    } catch {
      continue;
    }
    await new Promise((resolve, reject) => {
      const child = spawn(exe, ["--new-window", url], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      });
      child.once("error", reject);
      child.once("spawn", () => {
        child.unref();
        resolve();
      });
    });
    return true;
  }
  throw new Error(
    "Chrome ou Edge est nécessaire pour ouvrir la fenêtre d’impression. Ouvrez le lien de la planche dans votre navigateur.",
  );
}
