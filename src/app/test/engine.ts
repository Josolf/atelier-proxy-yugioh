// Solo deck test ("goldfish") following the current Master Rule: zones, the
// rules the game applies by itself, turn structure. Pure functions on an
// immutable state, so every action can be undone.

export type TestCard = {
  uid: string;
  name: string;
  entryKey: string | null;
  frame: string; // effect, normal, fusion, synchro, xyz, link, ritual, spell, trap, token…
  race: string; // spell/trap property: Field, Continuous, Equip, Quick-Play, Normal…
  level: number;
  atk: number | null;
  def: number | null;
  pendulum: boolean;
  extra: boolean; // belongs to the Extra Deck (Fusion, Synchro, Xyz, Link)
  token: boolean;
};
export type Placed = { uid: string; faceUp: boolean; defense: boolean; materials: string[]; counters: number };
export type Pile = { uid: string; faceUp: boolean };
export const PHASES = ["draw", "standby", "main1", "battle", "main2", "end"] as const;
export type Phase = (typeof PHASES)[number];
export const PHASE_LABELS: Record<Phase, string> = { draw: "Pioche", standby: "Standby", main1: "Main 1", battle: "Combat", main2: "Main 2", end: "Fin" };
export type State = {
  cards: Record<string, TestCard>;
  deck: string[]; // index 0 = top
  hand: string[];
  gy: string[]; // last = top
  banished: Pile[];
  extra: Pile[]; // face-up Pendulum monsters are public
  mmz: (Placed | null)[];
  emz: (Placed | null)[];
  stz: (Placed | null)[];
  field: Placed | null;
  turn: number;
  phase: Phase;
  first: boolean;
  normalSummon: boolean;
  lp: { me: number; opponent: number };
  log: string[];
};
export type Zone = "mmz" | "emz" | "stz" | "field" | "hand" | "deck" | "gy" | "banished" | "extra";
export type Where =
  | { zone: "hand" }
  | { zone: "gy" }
  | { zone: "deck"; at: "top" | "bottom" | "shuffle" }
  | { zone: "banished"; faceUp?: boolean }
  | { zone: "extra"; faceUp?: boolean }
  | { zone: "mmz" | "emz" | "stz"; index: number; faceUp?: boolean; defense?: boolean }
  | { zone: "field"; faceUp?: boolean };

export const isMonster = (c: TestCard) => !["spell", "trap"].includes(c.frame);
export const isFieldSpell = (c: TestCard) => c.frame === "spell" && /field/i.test(c.race);
export const tributesFor = (c: TestCard) => (c.extra || !isMonster(c) || c.token ? 0 : c.level >= 7 ? 2 : c.level >= 5 ? 1 : 0);

export function shuffle<T>(list: T[], random = Math.random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const log = (s: State, message: string): State => ({ ...s, log: [...s.log.slice(-199), `T${s.turn} · ${message}`] });

// New game: shuffled Main Deck, Extra Deck aside, opening hand of 5.
export function newGame(cards: TestCard[], first: boolean, random = Math.random): State {
  const registry = Object.fromEntries(cards.map((c) => [c.uid, c]));
  const main = cards.filter((c) => !c.extra && !c.token).map((c) => c.uid);
  const base: State = {
    cards: registry,
    deck: shuffle(main, random),
    hand: [],
    gy: [],
    banished: [],
    extra: cards.filter((c) => c.extra).map((c) => ({ uid: c.uid, faceUp: false })),
    mmz: [null, null, null, null, null],
    emz: [null, null],
    stz: [null, null, null, null, null],
    field: null,
    turn: 1,
    phase: "main1",
    first,
    normalSummon: false,
    lp: { me: 8000, opponent: 8000 },
    log: [],
  };
  return log(draw(base, 5, true), first ? "Vous commencez : pas de pioche au premier tour." : "Vous jouez en second.");
}

export function draw(s: State, n = 1, silent = false): State {
  const count = Math.min(n, s.deck.length);
  const next = { ...s, deck: s.deck.slice(count), hand: [...s.hand, ...s.deck.slice(0, count)] };
  if (silent) return next;
  return log(next, count < n ? `Pioche de ${count} carte(s) : le Deck est vide.` : `Pioche ${count === 1 ? "1 carte" : `${count} cartes`}.`);
}

// Next turn: Draw Phase draw (the first player skips it on turn 1), then Main Phase 1.
export function nextTurn(s: State): State {
  const t = { ...s, turn: s.turn + 1, phase: "draw" as Phase, normalSummon: false };
  if (!t.deck.length) return log({ ...t, phase: "main1" }, "Le Deck est vide : la pioche est impossible (défaite en duel réel).");
  return { ...draw(log(t, "Nouveau tour."), 1), phase: "main1" };
}

const field = (s: State) => [...s.mmz, ...s.emz, ...s.stz, s.field];
export function locate(s: State, uid: string): { zone: Zone; index?: number; host?: string } | null {
  for (const z of ["mmz", "emz", "stz"] as const) {
    const i = s[z].findIndex((p) => p?.uid === uid);
    if (i >= 0) return { zone: z, index: i };
    const host = s[z].find((p) => p?.materials.includes(uid));
    if (host) return { zone: z, index: s[z].indexOf(host), host: host.uid };
  }
  if (s.field?.uid === uid) return { zone: "field" };
  if (s.hand.includes(uid)) return { zone: "hand" };
  if (s.deck.includes(uid)) return { zone: "deck" };
  if (s.gy.includes(uid)) return { zone: "gy" };
  if (s.banished.some((p) => p.uid === uid)) return { zone: "banished" };
  if (s.extra.some((p) => p.uid === uid)) return { zone: "extra" };
  return null;
}
export const onField = (s: State, uid: string) => ["mmz", "emz", "stz", "field"].includes(locate(s, uid)?.zone || "") && !locate(s, uid)?.host;
export const placed = (s: State, uid: string) => field(s).find((p) => p?.uid === uid) || null;

// Removes a card from wherever it is. Leaving the field also sends its Xyz
// materials to the Graveyard (the game does it by itself).
function lift(s: State, uid: string): { state: State; from: ReturnType<typeof locate>; materials: string[] } {
  const from = locate(s, uid);
  let next = { ...s };
  let materials: string[] = [];
  if (!from) return { state: next, from, materials };
  if (from.host) {
    for (const z of ["mmz", "emz", "stz"] as const)
      next[z] = next[z].map((p) => (p?.uid === from.host ? { ...p, materials: p.materials.filter((m) => m !== uid) } : p));
    return { state: next, from, materials };
  }
  if (from.zone === "mmz" || from.zone === "emz" || from.zone === "stz") {
    materials = next[from.zone][from.index!]!.materials;
    next[from.zone] = next[from.zone].map((p, i) => (i === from.index ? null : p));
  } else if (from.zone === "field") next.field = null;
  else if (from.zone === "hand") next.hand = next.hand.filter((u) => u !== uid);
  else if (from.zone === "deck") next.deck = next.deck.filter((u) => u !== uid);
  else if (from.zone === "gy") next.gy = next.gy.filter((u) => u !== uid);
  else if (from.zone === "banished") next.banished = next.banished.filter((p) => p.uid !== uid);
  else if (from.zone === "extra") next.extra = next.extra.filter((p) => p.uid !== uid);
  if (materials.length) next = { ...next, gy: [...next.gy, ...materials] };
  return { state: next, from, materials };
}

const ZONE_NAMES: Record<string, string> = {
  hand: "la main", gy: "le Cimetière", deck: "le Deck", banished: "les cartes bannies", extra: "l’Extra Deck",
  mmz: "une Zone Monstre", emz: "une Zone Monstre Extra", stz: "une Zone Magie & Piège", field: "la Zone Terrain",
};

// Moves a card, applying the rules the game enforces by itself.
export function move(s: State, uid: string, to: Where, verb = "déplacé"): State {
  const card = s.cards[uid];
  const { state, from, materials } = lift(s, uid);
  let next = state;
  const wasOnField = !!from && ["mmz", "emz", "stz", "field"].includes(from.zone) && !from.host;
  let target = to;
  let note = "";
  // A Token leaving the field ceases to exist.
  if (card.token && !["mmz", "emz"].includes(target.zone)) {
    const { [uid]: _gone, ...cards } = next.cards;
    return log({ ...next, cards }, `${card.name} quitte le terrain et disparaît.`);
  }
  // Pendulum Monsters leaving the field go face-up to the Extra Deck instead of the GY.
  if (card.pendulum && wasOnField && target.zone === "gy") {
    target = { zone: "extra", faceUp: true };
    note = " (monstre Pendule : face recto dans l’Extra Deck)";
  }
  // Extra Deck monsters can never be in the hand or the Main Deck.
  if (card.extra && (target.zone === "hand" || target.zone === "deck")) {
    target = { zone: "extra", faceUp: false };
    note = " (monstre de l’Extra Deck : renvoyé dans l’Extra Deck)";
  }
  switch (target.zone) {
    case "hand":
      next = { ...next, hand: [...next.hand, uid] };
      break;
    case "gy":
      next = { ...next, gy: [...next.gy, uid] };
      break;
    case "deck":
      next = {
        ...next,
        deck: target.at === "top" ? [uid, ...next.deck] : target.at === "bottom" ? [...next.deck, uid] : shuffle([...next.deck, uid]),
      };
      break;
    case "banished":
      next = { ...next, banished: [...next.banished, { uid, faceUp: target.faceUp !== false }] };
      break;
    case "extra":
      next = { ...next, extra: [...next.extra, { uid, faceUp: !!target.faceUp }] };
      break;
    case "field": {
      // A new Field Spell replaces the one already there.
      if (next.field) {
        const old = next.field.uid;
        next = { ...next, field: null, gy: [...next.gy, old] };
        note = ` (${s.cards[old].name} remplacée, envoyée au Cimetière)`;
      }
      next = { ...next, field: { uid, faceUp: target.faceUp !== false, defense: false, materials: [], counters: 0 } };
      break;
    }
    default: {
      const zone = target.zone;
      const occupant = next[zone][target.index];
      if (occupant) return s; // zones hold one card: the move is refused
      const slot: Placed = { uid, faceUp: target.faceUp !== false, defense: !!target.defense, materials: [], counters: 0 };
      next = { ...next, [zone]: next[zone].map((p, i) => (i === target.index ? slot : p)) };
    }
  }
  const dest = target.zone === "deck" ? (target.at === "top" ? "le dessus du Deck" : target.at === "bottom" ? "le dessous du Deck" : "le Deck (mélangé)") : ZONE_NAMES[target.zone];
  const lost = materials.length ? ` ; ${materials.length} matériel(s) au Cimetière` : "";
  return log(next, `${card.name} ${verb} vers ${dest}${note}${lost}.`);
}

export const freeIndex = (s: State, zone: "mmz" | "emz" | "stz", prefer?: number[]) =>
  (prefer || s[zone].map((_, i) => i)).find((i) => !s[zone][i]) ?? -1;

// Normal Summon / Set from the hand: 1 per turn, Tributes by Level.
export function normalSummon(s: State, uid: string, index: number, set: boolean, tributes: string[] = []): State {
  let next = s;
  for (const t of tributes) next = move(next, t, { zone: "gy" }, "sacrifié");
  const verb = set ? "posé" : tributes.length ? "Invoqué par Sacrifice" : "Invoqué Normalement";
  const after = move(next, uid, { zone: "mmz", index, faceUp: !set, defense: set }, verb);
  if (after === next) return s; // target zone occupied
  const result = { ...after, normalSummon: true };
  return s.normalSummon ? log(result, "Attention : l’Invocation Normale de ce tour était déjà utilisée.") : result;
}
export function changePosition(s: State, uid: string): State {
  const map = (p: Placed | null) => (p?.uid === uid ? { ...p, defense: !p.defense, faceUp: true } : p);
  const card = s.cards[uid];
  const before = placed(s, uid);
  return log({ ...s, mmz: s.mmz.map(map), emz: s.emz.map(map) }, `${card.name} passe en ${before?.defense ? "Position d’Attaque" : "Position de Défense"}${before?.faceUp ? "" : " (Invocation Flip)"}.`);
}
export function flip(s: State, uid: string): State {
  const map = (p: Placed | null) => (p?.uid === uid ? { ...p, faceUp: !p.faceUp } : p);
  const p = placed(s, uid);
  const card = s.cards[uid];
  const next = { ...s, mmz: s.mmz.map(map), emz: s.emz.map(map), stz: s.stz.map(map), field: s.field?.uid === uid ? { ...s.field, faceUp: !s.field.faceUp } : s.field };
  return log(next, p?.faceUp ? `${card.name} est retournée face verso.` : isMonster(card) && !s.stz.some((z) => z?.uid === uid) ? `${card.name} est retournée face recto.` : `${card.name} est activée.`);
}
export function attach(s: State, host: string, material: string): State {
  if (host === material) return s;
  const { state } = lift(s, material);
  const map = (p: Placed | null) => (p?.uid === host ? { ...p, materials: [...p.materials, material] } : p);
  return log({ ...state, mmz: state.mmz.map(map), emz: state.emz.map(map) }, `${s.cards[material].name} devient matériel Xyz de ${s.cards[host].name}.`);
}
export function setCounters(s: State, uid: string, delta: number): State {
  const map = (p: Placed | null) => (p?.uid === uid ? { ...p, counters: Math.max(0, p.counters + delta) } : p);
  return { ...s, mmz: s.mmz.map(map), emz: s.emz.map(map), stz: s.stz.map(map), field: s.field?.uid === uid ? map(s.field) : s.field };
}
let tokenCount = 0;
export function createToken(s: State, index: number, atk = 0, def = 0, defense = false): State {
  const uid = `token-${Date.now()}-${tokenCount++}`;
  const token: TestCard = { uid, name: "Jeton", entryKey: null, frame: "token", race: "", level: 1, atk, def, pendulum: false, extra: false, token: true };
  const next = { ...s, cards: { ...s.cards, [uid]: token } };
  return move(next, uid, { zone: "mmz", index, faceUp: true, defense }, "Invoqué Spécialement");
}
export function adjustLp(s: State, who: "me" | "opponent", delta: number): State {
  const value = Math.max(0, s.lp[who] + delta);
  return log({ ...s, lp: { ...s.lp, [who]: value } }, `${who === "me" ? "Vos LP" : "LP adverses"} : ${s.lp[who]} → ${value}${value === 0 ? " (victoire/défaite)" : ""}.`);
}
// Excavate / mill: top cards of the Deck to the Graveyard.
export function mill(s: State, n: number): State {
  const taken = s.deck.slice(0, n);
  return log({ ...s, deck: s.deck.slice(n), gy: [...s.gy, ...taken] }, `${taken.length} carte(s) du dessus du Deck envoyée(s) au Cimetière.`);
}
export const shuffleDeck = (s: State) => log({ ...s, deck: shuffle(s.deck) }, "Deck mélangé.");
// Mulligan-style redraw for testing openings: hand back, shuffle, draw 5.
export function redraw(s: State): State {
  const next = { ...s, deck: shuffle([...s.deck, ...s.hand]), hand: [] };
  return log(draw(next, 5, true), "Nouvelle main de départ (main remélangée dans le Deck).");
}
export const emzUsed = (s: State) => s.emz.filter(Boolean).length;

// Active copies of the Main and Extra Deck (the Side Deck is not played).
export function cardsFromEntries(entries: { key: string; quantity: number; disabled?: boolean; section?: string; card: any }[]): TestCard[] {
  const cards: TestCard[] = [];
  for (const e of entries) {
    if (e.disabled === true || e.section === "side") continue;
    const frame = String(e.card.frameType || "effect").split("_")[0];
    const extra = ["fusion", "synchro", "xyz", "link"].includes(frame);
    if (!e.section && !extra && /Fusion|Synchro|XYZ|Link/i.test(e.card.type || "")) continue;
    for (let i = 0; i < e.quantity; i++)
      cards.push({
        uid: `${e.key}#${i}`,
        name: e.card.name,
        entryKey: e.key,
        frame,
        race: e.card.race || "",
        level: frame === "link" ? 0 : Number(e.card.level) || 0,
        atk: Number.isFinite(e.card.atk) ? e.card.atk : null,
        def: frame === "link" ? null : Number.isFinite(e.card.def) ? e.card.def : null,
        pendulum: String(e.card.frameType || "").includes("pendulum"),
        extra,
        token: false,
      });
  }
  return cards;
}
