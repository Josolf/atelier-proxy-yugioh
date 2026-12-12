import test from "node:test";
import assert from "node:assert/strict";
import { politeQueue } from "../server/polite-queue.mjs";

const instant = { gap: 0, wait: () => Promise.resolve() };

test("File polie : une requête à la fois, les urgentes avant celles d'arrière-plan", async () => {
  const order = [];
  let active = 0;
  const queue = politeQueue(instant);
  const task = (name) => async () => {
    active++;
    assert.equal(active, 1, "jamais deux requêtes en même temps");
    await new Promise((r) => setTimeout(r, 5));
    order.push(name);
    active--;
    return name;
  };
  const jobs = [
    queue.run(task("fond 1"), { background: true }).promise,
    queue.run(task("fond 2"), { background: true }).promise,
    queue.run(task("urgent"), {}).promise,
  ];
  await Promise.all(jobs);
  // "fond 1" a déjà démarré ; l'urgente passe avant "fond 2".
  assert.deepEqual(order, ["fond 1", "urgent", "fond 2"]);
});

test("File polie : requête d'arrière-plan devenue inutile abandonnée, ou promue si quelqu'un l'attend", async () => {
  const sent = [];
  const queue = politeQueue(instant);
  let stale = false;
  const blocker = queue.run(async () => sent.push("en cours"), {});
  const dropped = queue.run(async () => sent.push("abandonnée"), { background: true, skip: () => stale, fallback: "cache" });
  const promoted = queue.run(async () => (sent.push("promue"), "texte"), { background: true, skip: () => stale });
  promoted.promote();
  stale = true;
  await blocker.promise;
  assert.equal(await dropped.promise, "cache");
  assert.equal(await promoted.promise, "texte");
  assert.deepEqual(sent, ["en cours", "promue"]);
});
