import React from "react";
import { Compass, Plus, Search } from "lucide-react";

// Empty-deck welcome. The compact variant sits above the drop sections, so a
// new deck still offers the discovery deck without leaving the Cards view.
export function DeckWelcome({ busy, hydrated, onSearch, onExample, onBrowse, compact = false }: {
  busy: string; hydrated: boolean; onSearch: () => void; onExample: () => void; onBrowse: () => void; compact?: boolean;
}) {
  if (compact)
    return (
      <div className="deck-welcome">
        <div>
          <h2>Du deck à la table de jeu.</h2>
          <p>Recherchez vos cartes à gauche ou glissez-les dans une section, puis imprimez vos proxies à taille réelle.</p>
        </div>
        <div className="deck-welcome-actions">
          <button className="button primary" disabled={!!busy || !hydrated} onClick={onSearch}>
            <Search size={16} />
            Rechercher ma première carte
          </button>
          <button className="button secondary" disabled={!!busy || !hydrated} onClick={onBrowse}>
            <Compass size={16} />
            Explorer les decks
          </button>
          <button className="text-button sample-button" disabled={!!busy || !hydrated} onClick={onExample}>
            Essayer avec un deck découverte
          </button>
        </div>
      </div>
    );
  return (
<div className="empty-deck">
              <div className="empty-sheet" aria-hidden="true">
                {Array.from({ length: 9 }, (_, i) => (
                  <span key={i}>{i === 4 ? <Plus size={27} /> : null}</span>
                ))}
              </div>
              <h1>Du deck à la table de jeu.</h1>
              <p>
                Choisissez vos cartes, ajustez les illustrations,
                <br />
                puis imprimez vos proxies à taille réelle.
              </p>
              <button
                className="button primary"
                disabled={!!busy || !hydrated}
                onClick={onSearch}
              >
                <Search size={16} />
                Rechercher ma première carte
              </button>
              <button
                className="text-button sample-button"
                disabled={!!busy || !hydrated}
                onClick={onExample}
              >
                Essayer avec un deck découverte
              </button>
              <div className="empty-specs">
                <span>
                  59 × 86 mm<small>Taille réelle</small>
                </span>
                <span>
                  9 cartes<small>Par feuille A4</small>
                </span>
                <span>
                  350 ppp<small>Rendu natif</small>
                </span>
              </div>
            </div>
  );
}
