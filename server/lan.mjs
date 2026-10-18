import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";

// Read-only access from a phone on the same network ("À la table"). Off by
// default, started from the PC only, protected by a secret token (in the QR
// code) or a 6-digit PIN, and stopped with the server.
export const LAN_COOKIE = "atelier_lan";
// GET only, and only what the table view needs: no write, no outbound request.
const ALLOWED = [
  /^\/$/,
  /^\/table(\/.*)?$/,
  /^\/t$/,
  /^\/assets\/[\w.-]+$/,
  /^\/asset\/(?!.*\.\.)[\w./%!'()-]+$/, // fonts and images of the card renderer
  /^\/api\/health$/,
  /^\/api\/decks$/,
  /^\/api\/decks\/[0-9a-f-]{36}$/,
  /^\/api\/images\/\d{1,12}$/,
  /^\/api\/card-names$/,
];

export function lanAddresses() {
  const all = Object.values(networkInterfaces()).flat().filter((a) => a && a.family === "IPv4" && !a.internal);
  // Home networks first (192.168.x, 10.x, 172.16-31.x).
  const score = (ip) => (/^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  return [...new Set(all.map((a) => a.address))].sort((a, b) => score(a) - score(b));
}

const same = (a, b) => typeof a === "string" && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const cookie = (req) => (req.headers.cookie || "").split(";").map((c) => c.trim().split("=")).find(([k]) => k === LAN_COOKIE)?.[1];

// host: "0.0.0.0" for the network; tests use 127.0.0.1 (no Windows firewall prompt).
export function lanAccess({ app, preferredPort = 3080, host = process.env.ATELIER_LAN_HOST || "0.0.0.0", now = Date.now }) {
  let server = null,
    token = "",
    pin = "",
    port = 0,
    startedAt = 0;
  const attempts = [];
  const status = () => {
    const addresses = server ? lanAddresses() : [];
    return {
      enabled: !!server,
      port,
      pin: server ? pin : "",
      startedAt: startedAt ? new Date(startedAt).toISOString() : null,
      addresses,
      // The QR code carries the token: scanning it signs the phone in.
      url: server && addresses[0] ? `http://${addresses[0]}:${port}/t?k=${token}` : "",
    };
  };
  // Express middleware, first in the app. Requests that arrived through the LAN
  // listener (tagged by it, not by any header) must authenticate and stay read-only.
  function middleware(req, res, next) {
    if (!req.viaLan) return next();
    if (req.method !== "GET" && req.method !== "HEAD") return res.status(403).json({ error: "Accès téléphone en lecture seule." });
    const url = new URL(req.url, "http://lan");
    if (url.pathname === "/t") {
      const k = url.searchParams.get("k");
      const p = url.searchParams.get("pin");
      let ok = same(k, token);
      if (!ok && p) {
        const recent = attempts.filter((t) => now() - t < 60000);
        attempts.splice(0, attempts.length, ...recent);
        if (recent.length >= 5) return res.status(429).type("html").send(page("Trop d’essais. Patientez une minute avant de saisir à nouveau le code."));
        attempts.push(now());
        ok = same(p, pin);
      }
      if (!ok) return res.status(k || p ? 401 : 200).type("html").send(page(k || p ? "Code incorrect." : ""));
      const deck = /^[0-9a-f-]{36}$/.test(url.searchParams.get("deck") || "") ? "/" + url.searchParams.get("deck") : "";
      res.setHeader("Set-Cookie", `${LAN_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`);
      return res.redirect(302, "/table" + deck);
    }
    if (!same(cookie(req), token)) return res.redirect(302, "/t");
    if (!ALLOWED.some((r) => r.test(url.pathname))) return res.status(403).json({ error: "Non disponible depuis le téléphone." });
    if (url.pathname === "/") return res.redirect(302, "/table");
    req.lan = true;
    next();
  }
  function page(message) {
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Atelier Proxy · À la table</title>
<style>body{font:16px system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh;background:#0f1f33;color:#fff}form{display:grid;gap:12px;padding:24px;max-width:320px;text-align:center}input{font-size:28px;letter-spacing:8px;text-align:center;padding:10px;border-radius:8px;border:0}button{font-size:18px;padding:12px;border:0;border-radius:8px;background:#2f6fc4;color:#fff}p{color:#cfe0f5}</style></head>
<body><form method="get" action="/t"><h1>Atelier Proxy</h1><p>Saisissez le code à 6 chiffres affiché sur le PC, ou scannez le QR code.</p>${message ? `<p role="alert"><strong>${message}</strong></p>` : ""}<input name="pin" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required aria-label="Code à 6 chiffres"><button>Se connecter</button></form></body></html>`;
  }
  return {
    status,
    async start() {
      if (server) return status();
      token = randomBytes(24).toString("base64url");
      pin = String(randomInt(0, 1000000)).padStart(6, "0");
      const http = createServer((req, res) => {
        req.viaLan = true;
        app(req, res);
      });
      for (let p = preferredPort; p < preferredPort + 10; p++) {
        try {
          await new Promise((resolve, reject) => {
            http.once("error", reject);
            http.listen(p, host, () => {
              http.off("error", reject);
              resolve();
            });
          });
          port = p;
          break;
        } catch (e) {
          if (e.code !== "EADDRINUSE") throw e;
        }
      }
      if (!port) throw Error("Aucun port libre pour l’accès téléphone (3080 à 3089).");
      server = http;
      startedAt = now();
      return status();
    },
    async stop() {
      if (server) await new Promise((r) => server.close(() => r()));
      server = null;
      token = pin = "";
      port = startedAt = 0;
      return status();
    },
    middleware,
  };
}
