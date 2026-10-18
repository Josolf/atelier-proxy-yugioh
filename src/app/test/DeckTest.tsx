import React, { useEffect, useMemo, useRef, useState } from "react";
import { Undo2, SkipForward, Hand, RotateCcw, Dices, Coins, Swords, Shuffle, Layers3, Minus, Plus, X } from "lucide-react";
import { CARD_BACK_URL } from "../../domain.mjs";
import type { Entry } from "../../render";
import { Dialog } from "../components";
import * as E from "./engine";
import { CardPreview } from "../CardPreview";

type Images = Record<string, string | undefined>;
type Pending =
  | { kind: "drop"; uid: string; zone: "mmz" | "emz" | "stz" | "field"; index: number; x: number; y: number }
  | { kind: "tribute"; uid: string; set: boolean; index: number; need: number; chosen: string[] }
  | { kind: "attach"; host: string; chosen: string[] };
type ListView = "deck" | "gy" | "banished" | "extra" | null;

const PILE_LABELS = { deck: "Deck", gy: "Cimetière", banished: "Bannies", extra: "Extra Deck" };

function CardFace({ card, faceUp, defense, images, selected, highlight, counters, materials, onClick, onDoubleClick, draggable, onDragStart, small, onHover }: {
  card: E.TestCard; faceUp: boolean; defense?: boolean; images: Images; selected?: boolean; highlight?: boolean; counters?: number; materials?: number;
  onClick?: () => void; onDoubleClick?: () => void; draggable?: boolean; onDragStart?: (e: React.DragEvent) => void; small?: boolean; onHover?: (on: boolean) => void;
}) {
  const src = card.token ? null : faceUp ? images[card.entryKey || ""] : CARD_BACK_URL;
  return (
    <button
      className={`test-card ${defense ? "defense" : ""} ${selected ? "selected" : ""} ${highlight ? "highlight" : ""} ${small ? "small" : ""}`}
      title={faceUp || !card.token ? card.name : "Carte face verso"}
      aria-label={`${card.name}${faceUp ? "" : " (face verso)"}${defense ? ", en Défense" : ""}`}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
      onFocus={() => onHover?.(true)}
      onBlur={() => onHover?.(false)}
      draggable={draggable}
      onDragStart={onDragStart}
    >
      {card.token ? (
        <span className="test-token">Jeton<small>{card.atk} / {card.def}</small></span>
      ) : src ? (
        <img src={src} alt="" draggable={false} />
      ) : (
        <span className="test-card-name">{card.name}</span>
      )}
      {!!materials && <span className="test-badge materials" title={`${materials} matériel(s) Xyz`}>{materials}</span>}
      {!!counters && <span className="test-badge counters" title={`${counters} compteur(s)`}>●{counters}</span>}
    </button>
  );
}

export function DeckTest({ entries, images, onClose }: { entries: Entry[]; images: Images; onClose: () => void }) {
  const cards = useMemo(() => E.cardsFromEntries(entries), [entries]);
  const mainCount = cards.filter((c) => !c.extra).length;
  const [first, setFirst] = useState(true);
  const [state, setState] = useState(() => E.newGame(cards, true));
  const [history, setHistory] = useState<E.State[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [list, setList] = useState<ListView>(null);
  const [lpInput, setLpInput] = useState("");
  const drag = useRef<string | null>(null);
  const s = state;
  function apply(next: E.State) {
    if (next === s) return;
    setHistory((h) => [...h.slice(-99), s]);
    setState(next);
  }
  function undo() {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory((h) => h.slice(0, -1));
    setState(previous);
    setPending(null);
  }
  function restart(goFirst = first) {
    setFirst(goFirst);
    setHistory([]);
    setState(E.newGame(cards, goFirst));
    setSelected(null);
    setPending(null);
    setList(null);
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !(e.target as HTMLElement).closest("input")) {
        e.preventDefault();
        undo();
      } else if (e.key === "Escape" && (pending || selected)) {
        // First Escape cancels the current choice or selection, not the whole test.
        e.preventDefault();
        e.stopPropagation();
        if (pending) setPending(null);
        else setSelected(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  // Hovered card shown large in the side panel; the selected card keeps its actions.
  const [hovered, setHovered] = useState<string | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>();
  function hoverCard(uid: string | null) {
    clearTimeout(hoverTimer.current);
    if (uid) setHovered(uid);
    else hoverTimer.current = setTimeout(() => setHovered(null), 120);
  }
  const byKey = useMemo(() => new Map(entries.map((e) => [e.key, e])), [entries]);
  const previewUid = hovered && s.cards[hovered] ? hovered : selected && s.cards[selected] ? selected : null;
  const preview = previewUid ? s.cards[previewUid] : null;
  const previewEntry = preview?.entryKey ? byKey.get(preview.entryKey) : undefined;
  const card = selected ? s.cards[selected] : null;
  const where = selected ? E.locate(s, selected) : null;
  const slot = selected ? E.placed(s, selected) : null;

  // Zone a card goes to when an action does not say where.
  const freeMonsterZone = (fromExtra: boolean) => {
    if (fromExtra && !E.emzUsed(s)) {
      const e = E.freeIndex(s, "emz");
      if (e >= 0) return { zone: "emz" as const, index: e };
    }
    const m = E.freeIndex(s, "mmz", [2, 1, 3, 0, 4]);
    return m >= 0 ? { zone: "mmz" as const, index: m } : null;
  };
  const freeSpellZone = (pendulum = false) => {
    const i = E.freeIndex(s, "stz", pendulum ? [0, 4] : [2, 1, 3, 0, 4]);
    return i >= 0 ? i : -1;
  };
  function specialSummon(uid: string, defense = false) {
    const target = freeMonsterZone(s.cards[uid].extra);
    if (!target) return apply(E.move(s, uid, { zone: "gy" }, "ne trouve pas de zone libre : envoyé"));
    apply(E.move(s, uid, { ...target, faceUp: true, defense }, "Invoqué Spécialement"));
  }
  function startNormal(uid: string, set: boolean, index?: number) {
    const need = E.tributesFor(s.cards[uid]);
    const free = index ?? E.freeIndex(s, "mmz", [2, 1, 3, 0, 4]);
    if (need > 0) return setPending({ kind: "tribute", uid, set, index: free, need, chosen: [] });
    if (free < 0) return;
    apply(E.normalSummon(s, uid, free, set));
  }
  function confirmTribute(p: Extract<Pending, { kind: "tribute" }>, without = false) {
    let index = p.index;
    // A tribute frees its zone: summon there if no zone was free.
    if (index < 0 || p.chosen.some((u) => E.locate(s, u)?.index === index && E.locate(s, u)?.zone === "mmz")) index = E.locate(s, p.chosen[0])?.index ?? E.freeIndex(s, "mmz");
    apply(E.normalSummon(s, p.uid, index, p.set, without ? [] : p.chosen));
    setPending(null);
  }
  function activate(uid: string, set: boolean, index?: number) {
    const c = s.cards[uid];
    if (E.isFieldSpell(c)) return apply(E.move(s, uid, { zone: "field", faceUp: !set }, set ? "posée" : "activée"));
    const i = index ?? freeSpellZone();
    if (i < 0) return;
    apply(E.move(s, uid, { zone: "stz", index: i, faceUp: !set }, set ? "posée" : "activée"));
  }
  function onCardClick(uid: string) {
    if (pending?.kind === "tribute") {
      const loc = E.locate(s, uid);
      if (!loc || !["mmz", "emz"].includes(loc.zone) || uid === pending.uid) return;
      const chosen = pending.chosen.includes(uid) ? pending.chosen.filter((u) => u !== uid) : [...pending.chosen, uid].slice(0, pending.need);
      return setPending({ ...pending, chosen });
    }
    if (pending?.kind === "attach") {
      if (uid === pending.host) return;
      const chosen = pending.chosen.includes(uid) ? pending.chosen.filter((u) => u !== uid) : [...pending.chosen, uid];
      return setPending({ ...pending, chosen });
    }
    setSelected(uid);
  }
  function drop(e: React.DragEvent, target: E.Where) {
    e.preventDefault();
    const uid = drag.current;
    drag.current = null;
    if (!uid) return;
    const c = s.cards[uid];
    const from = E.locate(s, uid);
    // Only Field Spells go to the Field Zone.
    if (target.zone === "field" && !E.isFieldSpell(c)) return;
    // From the hand or the Extra Deck to a zone: ask how, as in the game.
    if (["mmz", "emz", "stz", "field"].includes(target.zone) && (from?.zone === "hand" || (from?.zone === "extra" && ["mmz", "emz"].includes(target.zone)))) {
      if (target.zone !== "field" && "index" in target && (s as any)[target.zone][target.index]) return;
      return setPending({ kind: "drop", uid, zone: target.zone as any, index: "index" in target ? target.index : 0, x: e.clientX, y: e.clientY });
    }
    apply(E.move(s, uid, target));
  }
  const dropProps = (target: E.Where) => ({
    onDragOver: (e: React.DragEvent) => drag.current && e.preventDefault(),
    onDrop: (e: React.DragEvent) => drop(e, target),
  });
  const face = (uid: string, p: { faceUp: boolean; defense?: boolean; counters?: number; materials?: string[] }, extra: any = {}) => (
    <CardFace
      key={uid}
      card={s.cards[uid]}
      faceUp={p.faceUp}
      defense={p.defense}
      counters={p.counters}
      materials={p.materials?.length}
      images={images}
      selected={selected === uid}
      highlight={(pending?.kind === "tribute" || pending?.kind === "attach") && pending.chosen.includes(uid)}
      onClick={() => onCardClick(uid)}
      onHover={(on: boolean) => hoverCard(on ? uid : null)}
      draggable
      onDragStart={(e) => {
        drag.current = uid;
        e.dataTransfer.effectAllowed = "move";
      }}
      {...extra}
    />
  );
  const zone = (z: "mmz" | "emz" | "stz", i: number, label: string) => {
    const p = s[z][i];
    return (
      <div key={z + i} className={`test-zone ${z} ${p ? "filled" : ""}`} {...dropProps({ zone: z, index: i, faceUp: true })} aria-label={label}>
        {p ? face(p.uid, p, { onDoubleClick: () => z !== "stz" && apply(E.changePosition(s, p.uid)) }) : <span className="test-zone-label">{label}</span>}
      </div>
    );
  };
  const pile = (key: "deck" | "gy" | "banished" | "extra") => {
    const items = key === "deck" ? s.deck.map((uid) => ({ uid, faceUp: false })) : key === "gy" ? s.gy.map((uid) => ({ uid, faceUp: true })) : s[key];
    const top = key === "gy" || key === "banished" ? items[items.length - 1] : items[0];
    return (
      <div className={`test-zone pile ${key}`} {...dropProps(key === "deck" ? { zone: "deck", at: "top" } : { zone: key })} aria-label={PILE_LABELS[key]}>
        <button className="test-pile" onClick={() => setList(list === key ? null : key)} title={`${PILE_LABELS[key]} : ${items.length} carte(s) — cliquer pour voir`}>
          {top ? (
            <img src={key === "deck" || (key === "extra" && !top.faceUp) || (key === "banished" && !top.faceUp) ? CARD_BACK_URL : images[s.cards[top.uid]?.entryKey || ""] || CARD_BACK_URL} alt="" draggable={false} />
          ) : (
            <span className="test-zone-label">{PILE_LABELS[key]}</span>
          )}
          <span className="test-pile-count">{items.length}</span>
        </button>
      </div>
    );
  };

  // Actions for the selected card, by location (only those the game allows).
  const actions: [string, () => void][] = [];
  if (card && where) {
    const monster = E.isMonster(card);
    const to = (w: E.Where, verb?: string) => () => apply(E.move(s, card.uid, w, verb));
    if (where.host) {
      actions.push(["Détacher (au Cimetière)", to({ zone: "gy" }, "détaché")]);
    } else if (where.zone === "hand") {
      if (monster) {
        actions.push(["Invoquer Normalement", () => startNormal(card.uid, false)], ["Poser (face verso en Défense)", () => startNormal(card.uid, true)], ["Invoquer Spécialement (effet)", () => specialSummon(card.uid)]);
        if (card.pendulum) actions.push(["Placer en Zone Pendule", () => { const i = freeSpellZone(true); if (i >= 0) apply(E.move(s, card.uid, { zone: "stz", index: i }, "placé en Zone Pendule")); }]);
      } else actions.push(["Activer", () => activate(card.uid, false)], ["Poser (face verso)", () => activate(card.uid, true)]);
      actions.push(["Défausser", to({ zone: "gy" }, "défaussé")], ["Bannir", to({ zone: "banished" }, "banni")], ["Remettre sur le Deck", to({ zone: "deck", at: "top" }, "remis")], ["Remettre sous le Deck", to({ zone: "deck", at: "bottom" }, "remis")], ["Mélanger dans le Deck", to({ zone: "deck", at: "shuffle" }, "mélangé")]);
    } else if (["mmz", "emz"].includes(where.zone)) {
      actions.push([slot?.faceUp ? (slot?.defense ? "Passer en Attaque" : "Passer en Défense") : "Invocation Flip", () => apply(E.changePosition(s, card.uid))]);
      if (slot?.faceUp) actions.push(["Retourner face verso", () => apply(E.flip(s, card.uid))]);
      if (s.phase === "battle" && slot?.faceUp && !slot.defense && card.atk) actions.push([`Attaque directe (−${card.atk} LP adverses)`, () => apply(E.adjustLp(s, "opponent", -card.atk!))]);
      if (card.frame === "xyz") actions.push(["Attacher des matériels Xyz", () => setPending({ kind: "attach", host: card.uid, chosen: [] })]);
    } else if (where.zone === "stz" || where.zone === "field") {
      actions.push([slot?.faceUp || s.field?.uid === card.uid && s.field.faceUp ? "Retourner face verso" : "Activer (retourner face recto)", () => apply(E.flip(s, card.uid))]);
    } else if (where.zone === "deck" || where.zone === "gy" || where.zone === "banished" || where.zone === "extra") {
      if (!card.extra) actions.push(["Ajouter à la main", to({ zone: "hand" }, "ajouté")]);
      if (monster) actions.push(["Invoquer Spécialement", () => specialSummon(card.uid)], ["Invoquer Spécialement en Défense", () => specialSummon(card.uid, true)]);
      else actions.push(["Placer sur le terrain (activée)", () => activate(card.uid, false)]);
    }
    // Generic moves (the hand already lists its own: discard, banish, back to the Deck).
    if (!where.host && where.zone !== "hand") {
      if (where.zone !== "gy") actions.push([E.onField(s, card.uid) ? "Détruire / envoyer au Cimetière" : "Envoyer au Cimetière", to({ zone: "gy" }, "envoyé")]);
      if (where.zone !== "banished") actions.push(["Bannir", to({ zone: "banished" }, "banni")], ["Bannir face verso", to({ zone: "banished", faceUp: false }, "banni face verso")]);
      if (E.onField(s, card.uid) || ["gy", "banished"].includes(where.zone)) {
        if (!card.extra) actions.push(["Renvoyer en main", to({ zone: "hand" }, "renvoyé")]);
        actions.push([card.extra ? "Renvoyer dans l’Extra Deck" : "Renvoyer dans le Deck (mélangé)", to(card.extra ? { zone: "extra" } : { zone: "deck", at: "shuffle" }, "renvoyé")]);
        if (!card.extra) actions.push(["Remettre sur le Deck", to({ zone: "deck", at: "top" }, "remis")]);
      }
    }
  }
  const listItems: E.Pile[] = list === "deck" ? s.deck.map((uid) => ({ uid, faceUp: true })) : list === "gy" ? [...s.gy].reverse().map((uid) => ({ uid, faceUp: true })) : list ? [...s[list]].reverse() : [];
  const lp = (who: "me" | "opponent") => (
    <div className={`test-lp ${who}`}>
      <span>{who === "me" ? "Vos LP" : "LP adverses"}</span>
      <strong>{s.lp[who]}</strong>
      <button className="icon-button" aria-label={`Retirer ${lpInput || 1000} LP (${who === "me" ? "vous" : "adversaire"})`} onClick={() => apply(E.adjustLp(s, who, -(Number(lpInput) || 1000)))}><Minus size={14} /></button>
      <button className="icon-button" aria-label={`Ajouter ${lpInput || 1000} LP (${who === "me" ? "vous" : "adversaire"})`} onClick={() => apply(E.adjustLp(s, who, Number(lpInput) || 1000))}><Plus size={14} /></button>
    </div>
  );
  const drop_ = pending?.kind === "drop" ? pending : null;
  const dropCard = drop_ ? s.cards[drop_.uid] : null;
  return (
    <Dialog title="Tester le deck" full onClose={onClose}>
      <div className="deck-test">
        <div className="test-toolbar">
          <strong className="test-turn">Tour {s.turn}</strong>
          <div className="segmented test-phases" role="group" aria-label="Phase">
            {E.PHASES.map((p) => (
              <button key={p} aria-pressed={s.phase === p} onClick={() => setState({ ...s, phase: p })}>
                {E.PHASE_LABELS[p]}
              </button>
            ))}
          </div>
          <span className={`test-summon ${s.normalSummon ? "used" : ""}`} title="Une Invocation Normale (ou Pose) par tour">
            Invocation Normale : {s.normalSummon ? "utilisée" : "disponible"}
          </span>
          <button className="button primary" onClick={() => apply(E.nextTurn(s))}><SkipForward size={16} />Tour suivant</button>
          <button className="button secondary" onClick={() => apply(E.draw(s, 1))} disabled={!s.deck.length}><Hand size={16} />Piocher</button>
          <button className="button secondary" onClick={undo} disabled={!history.length} title="Ctrl+Z"><Undo2 size={16} />Annuler</button>
          <span className="test-spacer" />
          <label className="test-first">
            <select aria-label="Ordre de jeu" value={first ? "first" : "second"} onChange={(e) => restart(e.target.value === "first")}>
              <option value="first">Je commence</option>
              <option value="second">Je joue en second</option>
            </select>
          </label>
          <button className="button secondary" onClick={() => apply(E.redraw(s))} disabled={s.turn > 1 || s.hand.length !== 5}><Shuffle size={16} />Nouvelle main</button>
          <button className="button secondary" onClick={() => restart()}><RotateCcw size={16} />Nouvelle partie</button>
        </div>
        {(mainCount < 40 || mainCount > 60) && <p className="test-warning">Main Deck de {mainCount} cartes : un duel réel en exige 40 à 60. Le test reste possible.</p>}
        <div className="test-layout">
          <div className="test-board-wrap" onClick={(e) => e.target === e.currentTarget && setSelected(null)}>
            {lp("opponent")}
            <div className={`test-board ${pending?.kind === "tribute" || pending?.kind === "attach" ? "choosing" : ""}`}>
              <div className="test-row">
                <div className="test-zone empty" />
                <div className="test-zone empty" />
                {zone("emz", 0, "Zone Monstre Extra")}
                <div className="test-zone empty" />
                {zone("emz", 1, "Zone Monstre Extra")}
                <div className="test-zone empty" />
                {pile("banished")}
              </div>
              <div className="test-row">
                <div className={`test-zone field-zone ${s.field ? "filled" : ""}`} {...dropProps({ zone: "field" })} aria-label="Zone Terrain">
                  {s.field ? face(s.field.uid, s.field) : <span className="test-zone-label">Terrain</span>}
                </div>
                {[0, 1, 2, 3, 4].map((i) => zone("mmz", i, "Monstre"))}
                {pile("gy")}
              </div>
              <div className="test-row">
                {pile("extra")}
                {[0, 1, 2, 3, 4].map((i) => zone("stz", i, i === 0 || i === 4 ? "Magie/Piège · Pendule" : "Magie/Piège"))}
                {pile("deck")}
              </div>
            </div>
            {lp("me")}
            <div className="test-hand" {...dropProps({ zone: "hand" })} aria-label={`Main : ${s.hand.length} carte(s)`}>
              {s.hand.length ? s.hand.map((uid) => face(uid, { faceUp: true })) : <span className="test-zone-label">Main vide</span>}
            </div>
          </div>
          <aside className="test-side">
            {pending?.kind === "tribute" && (
              <div className="test-pending" role="status">
                <strong>Invocation par Sacrifice de {s.cards[pending.uid].name}</strong>
                <p>Niveau {s.cards[pending.uid].level} : choisissez {pending.need} monstre{pending.need > 1 ? "s" : ""} sur le terrain ({pending.chosen.length}/{pending.need}).</p>
                <div className="test-pending-actions">
                  <button className="button primary" disabled={pending.chosen.length !== pending.need} onClick={() => confirmTribute(pending)}>Sacrifier et {pending.set ? "Poser" : "Invoquer"}</button>
                  <button className="button secondary" onClick={() => confirmTribute(pending, true)} title="Pour une carte permettant l’Invocation sans Sacrifice">Sans sacrifice (effet)</button>
                  <button className="text-button" onClick={() => setPending(null)}>Annuler</button>
                </div>
              </div>
            )}
            {pending?.kind === "attach" && (
              <div className="test-pending" role="status">
                <strong>Matériels pour {s.cards[pending.host].name}</strong>
                <p>Cliquez sur les cartes à attacher (terrain, main, ou listes du Cimetière, du Deck…) : {pending.chosen.length} choisie(s).</p>
                <div className="test-pending-actions">
                  <button className="button primary" disabled={!pending.chosen.length} onClick={() => { let n = s; for (const m of pending.chosen) n = E.attach(n, pending.host, m); apply(n); setPending(null); }}>Attacher</button>
                  <button className="text-button" onClick={() => setPending(null)}>Annuler</button>
                </div>
              </div>
            )}
            {list && (
              <div className="test-list">
                <header>
                  <strong>{PILE_LABELS[list]} · {listItems.length}</strong>
                  {list === "deck" && <button className="text-button" onClick={() => apply(E.shuffleDeck(s))}><Shuffle size={13} />Mélanger</button>}
                  {list === "deck" && <button className="text-button" onClick={() => apply(E.mill(s, 1))}>Excaver 1 (au Cimetière)</button>}
                  <button className="icon-button" aria-label="Fermer la liste" onClick={() => setList(null)}><X size={16} /></button>
                </header>
                {list === "deck" && <p className="fine">Le Deck est montré dans l’ordre, du dessus vers le dessous (recherche d’une carte par un effet).</p>}
                <div className="test-list-cards">
                  {listItems.length ? listItems.map((p) => face(p.uid, { faceUp: list === "deck" || list === "gy" || p.faceUp || list === "extra" }, { small: true })) : <p className="fine">Aucune carte.</p>}
                </div>
              </div>
            )}
            {preview && (
              <div className="test-hover-preview" aria-live="polite">
                {preview.token || !previewEntry ? (
                  <div className="test-token big">Jeton<small>ATK {preview.atk} / DEF {preview.def}</small></div>
                ) : (
                  <CardPreview card={previewEntry.card} artId={previewEntry.artId} image={images[preview.entryKey || ""]} />
                )}
              </div>
            )}
            {card ? (
              <div className="test-preview">
                <strong className="test-actions-title">Actions · {card.name}</strong>
                <small>
                  {where?.host ? `Matériel Xyz de ${s.cards[where.host].name}` : where ? { hand: "Main", deck: "Deck", gy: "Cimetière", banished: "Bannie", extra: "Extra Deck", mmz: "Zone Monstre", emz: "Zone Monstre Extra", stz: "Zone Magie & Piège", field: "Zone Terrain" }[where.zone] : ""}
                  {slot ? ` · ${slot.faceUp ? "face recto" : "face verso"}${E.isMonster(card) && where?.zone !== "stz" ? (slot.defense ? " en Défense" : " en Attaque") : ""}` : ""}
                </small>
                <div className="test-actions">
                  {actions.filter(([label], i) => actions.findIndex(([l]) => l === label) === i).map(([label, run]) => (
                    <button key={label} className="button secondary" onClick={run}>
                      {label}
                    </button>
                  ))}
                  {slot && (
                    <div className="test-counters">
                      Compteurs : <button className="icon-button" aria-label="Retirer un compteur" onClick={() => apply(E.setCounters(s, card.uid, -1))}><Minus size={13} /></button>
                      <strong>{slot.counters}</strong>
                      <button className="icon-button" aria-label="Ajouter un compteur" onClick={() => apply(E.setCounters(s, card.uid, 1))}><Plus size={13} /></button>
                    </div>
                  )}
                  {slot?.materials.length ? (
                    <div className="test-materials">
                      <small>Matériels :</small>
                      {slot.materials.map((m) => face(m, { faceUp: true }, { small: true }))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              !list && !pending && !preview && (
                <div className="test-help">
                  <Layers3 size={22} />
                  <p>Cliquez sur une carte pour la voir et choisir une action, ou glissez-la vers une zone. Double-clic sur un monstre : changer de position. Cliquez sur une pile (Deck, Cimetière, Bannies, Extra Deck) pour la consulter.</p>
                </div>
              )
            )}
            <div className="test-tools">
              <label>
                <span>Valeur LP</span>
                <input type="number" min={0} step={100} placeholder="1000" aria-label="Valeur des points de vie à ajouter ou retirer" value={lpInput} onChange={(e) => setLpInput(e.target.value)} />
              </label>
              <button className="button secondary" onClick={() => apply({ ...s, log: [...s.log, `T${s.turn} · Dé : ${1 + Math.floor(Math.random() * 6)}.`] })}><Dices size={16} />Dé</button>
              <button className="button secondary" onClick={() => apply({ ...s, log: [...s.log, `T${s.turn} · Pièce : ${Math.random() < 0.5 ? "Pile" : "Face"}.`] })}><Coins size={16} />Pièce</button>
              <button className="button secondary" onClick={() => { const t = freeMonsterZone(false); if (t?.zone === "mmz") apply(E.createToken(s, t.index)); }}><Swords size={16} />Jeton</button>
            </div>
            <ol className="test-log" aria-label="Journal de la partie">
              {[...s.log].reverse().slice(0, 40).map((line, i) => <li key={s.log.length - i}>{line}</li>)}
            </ol>
          </aside>
        </div>
        {drop_ && dropCard && (
          <div className="test-popover" style={{ left: Math.min(drop_.x, innerWidth - 250), top: Math.min(drop_.y, innerHeight - 200) }} role="menu">
            <strong>{dropCard.name}</strong>
            {drop_.zone === "mmz" || drop_.zone === "emz" ? (
              E.isMonster(dropCard) ? (
                <>
                  {E.locate(s, drop_.uid)?.zone === "hand" && drop_.zone === "mmz" && (
                    <>
                      <button role="menuitem" onClick={() => { setPending(null); startNormal(drop_.uid, false, drop_.index); }}>Invoquer Normalement</button>
                      <button role="menuitem" onClick={() => { setPending(null); startNormal(drop_.uid, true, drop_.index); }}>Poser</button>
                    </>
                  )}
                  <button role="menuitem" onClick={() => { setPending(null); apply(E.move(s, drop_.uid, { zone: drop_.zone, index: drop_.index, faceUp: true }, "Invoqué Spécialement")); }}>Invoquer Spécialement en Attaque</button>
                  <button role="menuitem" onClick={() => { setPending(null); apply(E.move(s, drop_.uid, { zone: drop_.zone, index: drop_.index, faceUp: true, defense: true }, "Invoqué Spécialement")); }}>Invoquer Spécialement en Défense</button>
                </>
              ) : (
                <p className="fine">Une Magie ou un Piège se place dans une Zone Magie & Piège.</p>
              )
            ) : (
              <>
                <button role="menuitem" onClick={() => { setPending(null); E.isMonster(dropCard) ? apply(E.move(s, drop_.uid, { zone: "stz", index: drop_.index, faceUp: true }, "placé en Zone Pendule")) : activate(drop_.uid, false, drop_.index); }}>
                  {E.isMonster(dropCard) ? (dropCard.pendulum ? "Placer en Zone Pendule" : "Placer comme carte Magie (effet)") : "Activer"}
                </button>
                {!E.isMonster(dropCard) && <button role="menuitem" onClick={() => { setPending(null); activate(drop_.uid, true, drop_.index); }}>Poser face verso</button>}
              </>
            )}
            <button role="menuitem" className="text-button" onClick={() => setPending(null)}>Annuler</button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
