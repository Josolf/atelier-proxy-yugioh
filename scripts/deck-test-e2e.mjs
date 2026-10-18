// Deck test (solo board) scenario. Own isolated server on port 3021.
// SHOTS=<folder> saves screenshots of the board.
import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";

const directory = await mkdtemp(path.resolve("tmp/deck-test-"));
const server = spawn(process.execPath, ["server/index.mjs", "--production"], {
  env: { ...process.env, PORT: "3021", ATELIER_DATA_DIR: path.join(directory, "decks"), ATELIER_NO_BROWSER: "1", ATELIER_NO_IDLE_EXIT: "1" },
  windowsHide: true,
  stdio: "ignore",
});
const step = (m) => console.log("PASS: " + m);
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, name + ".png") });
let browser;
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch("http://127.0.0.1:3021/api/health")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:3021");
  await page.getByRole("button", { name: "Essayer avec un deck découverte" }).click();
  await expect(page.getByText("Toutes les cartes sont composées")).toBeVisible({ timeout: 120000 });
  await page.getByRole("button", { name: "Tester le deck" }).click();
  const board = page.getByRole("dialog", { name: "Tester le deck" });
  const hand = board.locator(".test-hand .test-card");
  await expect(board.getByText("Tour 1")).toBeVisible();
  // The discovery deck has 5 Main Deck cards: all of them are in the opening hand.
  await expect(hand).toHaveCount(5);
  await expect(board.locator(".test-warning")).toContainText("40 à 60");
  await expect(board.locator(".pile.extra .test-pile-count")).toHaveText("4");
  await shot(page, "test-1");
  step("main de départ de 5 cartes, Extra Deck à part, avertissement de taille");
  await board.locator('.test-hand .test-card[aria-label^="Floraison"]').hover();
  await expect(board.locator(".test-hover-preview h3")).toHaveText(/Floraison de Cendres/);
  await expect(board.locator(".test-hover-preview .card-preview-text")).toContainText(/annulez|nég/i);
  await shot(page, "test-hover");
  step("survol : carte en grand avec ses caractéristiques et son effet en français");

  // Drag a level 4 monster from the hand to a Monster Zone: the game asks how.
  const reborn = board.locator('.test-hand .test-card[aria-label^="Dragon Blanc"]');
  const monster = board.locator('.test-hand .test-card[aria-label^="Floraison"]');
  await monster.dragTo(board.locator(".test-zone.mmz").nth(2));
  await expect(board.locator(".test-popover")).toContainText("Invoquer Normalement");
  await board.locator(".test-popover").getByRole("menuitem", { name: "Invoquer Normalement" }).click();
  await expect(board.locator(".test-zone.mmz").nth(2).locator(".test-card")).toHaveAttribute("aria-label", /Floraison/);
  await expect(board.locator(".test-summon")).toHaveText(/utilisée/);
  step("glisser-déposer : Invocation Normale proposée puis effectuée");

  // Level 8 Blue-Eyes needs 2 Tributes: only one monster on the field.
  await reborn.click();
  await board.getByRole("button", { name: "Invoquer Normalement" }).click();
  await expect(board.locator(".test-pending")).toContainText("choisissez 2 monstres");
  await board.locator(".test-zone.mmz").nth(2).locator(".test-card").click();
  await expect(board.getByRole("button", { name: /Sacrifier et Invoquer/ })).toBeDisabled();
  await board.getByRole("button", { name: "Sans sacrifice (effet)" }).click();
  await expect(board.locator(".test-zone.mmz .test-card")).toHaveCount(2);
  step("Invocation par Sacrifice : 2 sacrifices exigés pour un Niveau 8, option « effet »");

  // Undo, position change, Graveyard, Extra Deck special summon to an EMZ.
  await board.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(board.locator(".test-zone.mmz .test-card")).toHaveCount(1);
  await board.locator(".test-zone.mmz").nth(2).locator(".test-card").dblclick();
  await expect(board.locator(".test-zone.mmz").nth(2).locator(".test-card")).toHaveClass(/defense/);
  await board.locator(".pile.extra .test-pile").click();
  await board.locator(".test-list .test-card").first().click();
  await board.getByRole("button", { name: "Invoquer Spécialement", exact: true }).click();
  await expect(board.locator(".test-zone.emz .test-card")).toHaveCount(1);
  await expect(board.locator(".pile.extra .test-pile-count")).toHaveText("3");
  await board.locator(".test-zone.emz .test-card").click();
  await board.getByRole("button", { name: "Renvoyer dans l’Extra Deck" }).click();
  await expect(board.locator(".pile.extra .test-pile-count")).toHaveText("4");
  step("annulation, changement de position, Extra Deck vers Zone Monstre Extra et retour");

  // Next turn draws (the deck is empty here: drawing is refused and logged).
  await board.getByRole("button", { name: "Tour suivant" }).click();
  await expect(board.getByText("Tour 2")).toBeVisible();
  await expect(board.locator(".test-log li").first()).toContainText(/Deck est vide/);
  await expect(board.locator(".test-summon")).toHaveText(/disponible/);
  await board.getByRole("button", { name: /Retirer 1000 LP \(adversaire\)/ }).click();
  await expect(board.locator(".test-lp.opponent strong")).toHaveText("7000");
  await shot(page, "test-2");
  step("tour suivant : Invocation Normale à nouveau disponible, Deck vide signalé, LP adverses");
  assert.deepEqual(errors, []);
  console.log("PASS: mode test du deck, aucune erreur JavaScript.");
} finally {
  await browser?.close();
  server.kill();
}
