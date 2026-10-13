import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Layers3 } from "lucide-react";
import { listDecks } from "../storage";

// Quick switch between recently edited decks, next to "Mes decks".
export function RecentDecksMenu({ deckId, disabled, onOpen, onLibrary }: { deckId: string; disabled: boolean; onOpen: (id: string) => void; onLibrary: () => void }) {
  const [open, setOpen] = useState(false);
  const [decks, setDecks] = useState<any[] | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    setDecks(null);
    listDecks().then(setDecks, () => setDecks([]));
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const others = (decks || []).filter((d) => d.id !== deckId).slice(0, 6);
  return (
    <div className="recent-decks" ref={root}>
      <button
        className="button secondary recent-decks-toggle"
        aria-label="Decks récents"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Decks récents"
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="recent-decks-menu" role="menu" aria-label="Decks récents">
          <small>Decks récents</small>
          {decks == null ? (
            <p className="fine">Chargement…</p>
          ) : others.length ? (
            others.map((deck) => (
              <button
                key={deck.id}
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onOpen(deck.id);
                }}
              >
                <Layers3 size={16} />
                <span>
                  <strong>{deck.name || "Sans titre"}</strong>
                  <small>
                    {deck.count} carte{deck.count !== 1 ? "s" : ""} · {new Date(deck.updatedAt).toLocaleDateString("fr-FR")}
                  </small>
                </span>
              </button>
            ))
          ) : (
            <p className="fine">Aucun autre deck pour l’instant.</p>
          )}
          <button
            role="menuitem"
            className="recent-decks-all"
            onClick={() => {
              setOpen(false);
              onLibrary();
            }}
          >
            Tous mes decks…
          </button>
        </div>
      )}
    </div>
  );
}
