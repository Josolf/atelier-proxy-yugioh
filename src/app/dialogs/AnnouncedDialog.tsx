import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { STATUS_LABELS } from "../../deck-restrictions.mjs";
import type { CardData, Entry } from "../../render";
import { Dialog } from "../components";
import { api } from "../api";
import type { Announced } from "../usePreferences";

// Banlist changes revealed before Konami publishes the full list. Noted by the
// user, shown as non-official, and ignored once the official list exists.
export function AnnouncedDialog({ entries, banlist, anticipated, setAnticipated, onClose }: {
  entries: Entry[]; banlist: any; anticipated: Announced[]; setAnticipated: (list: Announced[]) => void; onClose: () => void;
}) {
  const deckCards = useMemo(() => {
    const cards = new Map<number, CardData>();
    for (const e of entries) if (e.card.konami_id) cards.set(e.card.konami_id, e.card);
    return [...cards.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
  }, [entries]);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<CardData[]>([]);
  const [card, setCard] = useState<CardData | null>(null);
  const [status, setStatus] = useState(0);
  useEffect(() => {
    if (query.trim().length < 2) return setFound([]);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api(`q=${encodeURIComponent(query)}`, controller.signal)
        .then((r) => setFound(r.data.filter((c) => c.konami_id).slice(0, 8)))
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  const current = (id: number) => STATUS_LABELS[banlist?.byKonami?.[id] ?? 3];
  function add() {
    if (!card?.konami_id) return;
    setAnticipated([{ konamiId: card.konami_id, status, name: card.name }, ...anticipated.filter((a) => a.konamiId !== card.konami_id)]);
    setCard(null);
    setQuery("");
  }
  return (
    <Dialog title="Changements de banlist annoncés" wide onClose={onClose}>
      <div className="dialog-content announced">
        <p>
          Notez ici les cartes déjà révélées de la prochaine banlist. Choisissez ensuite « Changements annoncés » au-dessus du deck pour voir son effet avant d’imprimer.
        </p>
        <p className="fine">
          Non officiel : ces changements ne viennent pas de Konami et restent signalés comme tels. Dès que la liste officielle est publiée dans la base Konami, elle les remplace automatiquement.
        </p>
        <div className="announced-form">
          <label>
            <span>Carte du deck ouvert</span>
            <select
              aria-label="Carte du deck ouvert"
              value={card && deckCards.includes(card) ? card.konami_id : ""}
              onChange={(e) => setCard(deckCards.find((c) => c.konami_id === Number(e.target.value)) || null)}
            >
              <option value="">Choisir…</option>
              {deckCards.map((c) => (
                <option key={c.konami_id} value={c.konami_id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Ou rechercher une carte</span>
            <input aria-label="Rechercher une carte annoncée" value={query} placeholder="Nom FR / EN…" onChange={(e) => setQuery(e.target.value)} />
          </label>
          {found.length > 0 && (
            <ul className="announced-results" aria-label="Cartes trouvées">
              {found.map((c) => (
                <li key={c.id}>
                  <button className={card?.konami_id === c.konami_id ? "active" : ""} onClick={() => setCard(c)}>
                    {c.name}
                    {c.name_en && c.name_en !== c.name && <small> · {c.name_en}</small>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label>
            <span>Nouveau statut</span>
            <select aria-label="Nouveau statut annoncé" value={status} onChange={(e) => setStatus(Number(e.target.value))}>
              {STATUS_LABELS.map((label, n) => (
                <option key={n} value={n}>
                  {n === 3 ? "Illimitée (libérée)" : label}
                </option>
              ))}
            </select>
          </label>
          <button className="button primary" disabled={!card} onClick={add}>
            <Plus size={16} />
            {card ? `Ajouter « ${card.name} »` : "Choisissez une carte"}
          </button>
          {card && <p className="fine">Statut actuel : {current(card.konami_id)}.</p>}
        </div>
        <h3>
          {anticipated.length} changement{anticipated.length > 1 ? "s" : ""} noté{anticipated.length > 1 ? "s" : ""}
        </h3>
        {anticipated.length ? (
          <ul className="announced-list">
            {anticipated.map((a) => (
              <li key={a.konamiId}>
                <span>
                  <strong>{a.name || `Carte ${a.konamiId}`}</strong>
                  <small>
                    {current(a.konamiId)} → {STATUS_LABELS[a.status]}
                  </small>
                </span>
                <button className="icon-button" aria-label={`Retirer le changement de ${a.name}`} onClick={() => setAnticipated(anticipated.filter((x) => x.konamiId !== a.konamiId))}>
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="fine">Aucun changement noté.</p>
        )}
      </div>
      <footer>
        {anticipated.length > 0 && (
          <button className="button secondary" onClick={() => setAnticipated([])}>
            Tout effacer
          </button>
        )}
        <button className="button primary" onClick={onClose}>
          Terminé
        </button>
      </footer>
    </Dialog>
  );
}
