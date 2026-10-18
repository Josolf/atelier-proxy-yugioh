import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Search, Hand, Shuffle, X, Layers3, LoaderCircle } from "lucide-react";
import { cardFields, frameLabel } from "../../domain.mjs";
import { SECTIONS, sectionOf } from "../../deck-transfer.mjs";
import { sectionTitle, entriesForSection } from "../../deck-sections.mjs";
import { renderCard, type Entry } from "../../render";
import { shuffle } from "../test/engine";
import { ATTRIBUTE_LABELS } from "../../deck-stats.mjs";

// Phone view "À la table": read-only decks, French card texts, opening hands.
type DeckSummary = { id: string; name: string; count: number; updatedAt: string };

function CardSheet({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const [image, setImage] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    renderCard(entry).then((r) => active && setImage(r.url), () => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [entry.key]);
  let fields: any = null;
  try {
    fields = cardFields(entry.card);
  } catch {}
  const c: any = entry.card;
  return (
    <div className="table-sheet" role="dialog" aria-modal="true" aria-label={entry.card.name}>
      <header>
        <button className="icon-button" aria-label="Fermer la carte" onClick={onClose}><X size={22} /></button>
        <strong>{entry.card.name}</strong>
      </header>
      <div className="table-sheet-body">
        {image ? <img src={image} alt={entry.card.name} /> : !failed ? <p className="table-loading"><LoaderCircle className="spin" size={20} /> Composition de la carte…</p> : null}
        <p className="table-type">{frameLabel(c)}{fields?.typeAbility?.length ? ` · ${fields.typeAbility.join(" / ")}` : ""}</p>
        {!["spell", "trap"].includes(String(c.frameType).split("_")[0]) && (
          <p className="table-stats">
            {c.attribute && <span>{ATTRIBUTE_LABELS[c.attribute as keyof typeof ATTRIBUTE_LABELS] || c.attribute}</span>}
            {c.linkval != null ? <span>LIEN-{c.linkval}</span> : c.level != null && <span>{String(c.frameType).startsWith("xyz") ? "Rang" : "Niveau"} {c.level}</span>}
            {c.scale != null && <span>Échelle {c.scale}</span>}
            <span>ATK {c.atk ?? "?"}{c.linkval == null ? ` / DEF ${c.def ?? "?"}` : ""}</span>
          </p>
        )}
        {fields?.pendulumEffect && (<><h3>Effet Pendule</h3><p className="table-text">{fields.pendulumEffect}</p></>)}
        <h3>{fields?.pendulumEffect ? "Effet de Monstre" : "Texte"}</h3>
        <p className="table-text">{fields?.effect || c.desc}</p>
        <p className="table-meta">× {entry.quantity} · {sectionTitle(sectionOf(entry))}{c.name_en && c.name_en !== c.name ? ` · ${c.name_en}` : ""}</p>
      </div>
    </div>
  );
}

function OpeningHand({ entries, onOpen }: { entries: Entry[]; onOpen: (e: Entry) => void }) {
  const pool = useMemo(() => entries.filter((e) => sectionOf(e) === "main" && e.disabled !== true).flatMap((e) => Array(e.quantity).fill(e)), [entries]);
  const [size, setSize] = useState(5);
  const [hand, setHand] = useState<Entry[]>(() => shuffle(pool).slice(0, 5));
  const draw = (n = size) => setHand(shuffle(pool).slice(0, n));
  return (
    <section className="table-hand" aria-label="Main de départ">
      <div className="table-hand-actions">
        <div className="segmented" role="group" aria-label="Taille de la main">
          <button aria-pressed={size === 5} onClick={() => { setSize(5); draw(5); }}>En premier (5)</button>
          <button aria-pressed={size === 6} onClick={() => { setSize(6); draw(6); }}>En second (6)</button>
        </div>
        <button className="button primary" onClick={() => draw()}><Shuffle size={16} />Repiocher</button>
      </div>
      <ul>
        {hand.map((e, i) => (
          <li key={i}>
            <button onClick={() => onOpen(e)}>
              <img src={`/api/images/${e.artId}`} alt="" />
              <span>{e.card.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="table-meta">Tirage aléatoire parmi les {pool.length} cartes actives du Main Deck.</p>
    </section>
  );
}

export function TableApp() {
  const [decks, setDecks] = useState<DeckSummary[] | null>(null);
  const [deckId, setDeckId] = useState(() => location.pathname.split("/")[2] || "");
  const [deck, setDeck] = useState<{ name: string; entries: Entry[] } | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Entry | null>(null);
  const [tab, setTab] = useState<"cards" | "hand">("cards");
  useEffect(() => {
    fetch("/api/decks").then((r) => (r.ok ? r.json() : Promise.reject())).then(setDecks, () => setError("Connexion perdue. Scannez à nouveau le QR code affiché sur le PC."));
  }, []);
  useEffect(() => {
    history.replaceState(null, "", deckId ? `/table/${deckId}` : "/table");
    setDeck(null);
    setOpen(null);
    if (!deckId) return;
    fetch(`/api/decks/${deckId}`).then((r) => (r.ok ? r.json() : Promise.reject())).then(setDeck, () => setError("Ce deck n’est plus disponible."));
  }, [deckId]);
  const match = (e: Entry) => !query.trim() || [e.card.name, e.card.name_en].some((n) => n?.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="table-app">
      <header className="table-top">
        {deckId ? (
          <button className="icon-button" aria-label="Tous les decks" onClick={() => setDeckId("")}><ArrowLeft size={22} /></button>
        ) : (
          <Layers3 size={22} />
        )}
        <div>
          <strong>{deck?.name || "Mes decks"}</strong>
          <small>Atelier Proxy · À la table · lecture seule</small>
        </div>
      </header>
      {error && <p className="table-error" role="alert">{error}</p>}
      {!deckId ? (
        decks == null ? (
          <p className="table-loading"><LoaderCircle className="spin" size={20} /> Chargement…</p>
        ) : (
          <ul className="table-decks">
            {decks.map((d) => (
              <li key={d.id}>
                <button onClick={() => setDeckId(d.id)}>
                  <strong>{d.name}</strong>
                  <small>{d.count} cartes · {new Date(d.updatedAt).toLocaleDateString("fr-FR")}</small>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : !deck ? (
        <p className="table-loading"><LoaderCircle className="spin" size={20} /> Chargement du deck…</p>
      ) : (
        <>
          <div className="table-tabs segmented" role="group" aria-label="Affichage">
            <button aria-pressed={tab === "cards"} onClick={() => setTab("cards")}><Layers3 size={16} />Cartes</button>
            <button aria-pressed={tab === "hand"} onClick={() => setTab("hand")}><Hand size={16} />Main de départ</button>
          </div>
          {tab === "hand" ? (
            <OpeningHand entries={deck.entries} onOpen={setOpen} />
          ) : (
            <>
              <label className="table-search">
                <Search size={18} />
                <input value={query} placeholder="Chercher une carte du deck" aria-label="Chercher une carte du deck" onChange={(e) => setQuery(e.target.value)} />
              </label>
              {SECTIONS.map((s) => {
                const list = entriesForSection(deck.entries, s).filter(match);
                if (!list.length) return null;
                return (
                  <section key={s} className="table-section">
                    <h2>{sectionTitle(s)} <small>{list.reduce((n, e) => n + e.quantity, 0)}</small></h2>
                    <ul>
                      {list.map((e) => (
                        <li key={e.key} className={e.disabled ? "disabled" : ""}>
                          <button onClick={() => setOpen(e)}>
                            <img src={`/api/images/${e.artId}`} alt="" loading="lazy" />
                            <span>
                              <strong>{e.card.name}</strong>
                              <small>{frameLabel(e.card)}</small>
                            </span>
                            <b>×{e.quantity}</b>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </>
          )}
        </>
      )}
      {open && <CardSheet entry={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
