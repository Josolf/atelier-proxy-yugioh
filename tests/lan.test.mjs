import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { lanAccess } from "../server/lan.mjs";

test("Accès téléphone : jeton ou PIN obligatoire, lecture seule, routes limitées, arrêt complet", async () => {
  const app = express();
  const lan = lanAccess({ app, preferredPort: 3190, host: "127.0.0.1" });
  app.use(lan.middleware);
  app.get("/api/decks", (_req, res) => res.json([{ id: "a" }]));
  app.post("/api/decks", (_req, res) => res.json({ created: true }));
  app.get("/api/lan", (_req, res) => res.json(lan.status()));
  assert.equal(lan.status().enabled, false);
  const status = await lan.start();
  assert.equal(status.enabled, true);
  assert.match(status.pin, /^\d{6}$/);
  const base = `http://127.0.0.1:${status.port}`;
  const get = (path, headers = {}) => fetch(base + path, { redirect: "manual", headers });
  try {
    assert.equal((await get("/api/decks")).headers.get("location"), "/t", "sans jeton : renvoi vers la connexion");
    assert.equal((await get("/t?k=faux")).status, 401);
    const token = new URL(status.url).searchParams.get("k");
    const login = await get(`/t?k=${token}&deck=12345678-1234-1234-1234-123456789abc`);
    assert.equal(login.status, 302);
    assert.equal(login.headers.get("location"), "/table/12345678-1234-1234-1234-123456789abc");
    const cookie = login.headers.get("set-cookie").split(";")[0];
    assert.match(login.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
    assert.deepEqual(await (await get("/api/decks", { cookie })).json(), [{ id: "a" }]);
    assert.equal((await fetch(base + "/api/decks", { method: "POST", headers: { cookie } })).status, 403, "lecture seule");
    assert.equal((await get("/api/lan", { cookie })).status, 403, "réglages réservés au PC");
    // PIN: correct code works, 5 wrong attempts per minute at most.
    assert.equal((await get(`/t?pin=${status.pin}`)).status, 302);
    const wrong = status.pin === "000000" ? "111111" : "000000";
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await get(`/t?pin=${wrong}`)).status);
    assert.deepEqual(codes, [401, 401, 401, 401, 429, 429]);
  } finally {
    await lan.stop();
  }
  assert.equal(lan.status().enabled, false);
  await assert.rejects(fetch(base + "/api/decks"));
});
