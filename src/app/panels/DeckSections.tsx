import React, { memo, useCallback, useRef } from "react";
import { Plus, LoaderCircle, Trash2, CircleHelp, ZoomIn } from "lucide-react";
import { SECTIONS } from "../../deck-transfer.mjs";
import { languageBadge } from "../../card-language.mjs";
import { sectionTitle, entriesForSection, sectionCountLabel, sectionLimitWarning, SORT_ORDERS } from "../../deck-sections.mjs";
import type { Entry } from "../../render";
import type { Picture } from "../types";
import { BanBadge, OptionHelp, Quantity } from "../components";
import { STATUS_LABELS } from "../../deck-restrictions.mjs";

type CardActions = {
  edit: (entry: Entry) => void;
  remove: (entry: Entry) => void;
  quantity: (key: string, n: number) => void;
  retry: () => void;
  startDrag: (event: React.DragEvent, payload: any) => void;
  finishDrag: () => void;
};

// Memoized: a newly composed card or a quantity change only re-renders that card.
const SHORT = ["⊘", "1", "2", "libre"];
const DeckCard = memo(function DeckCard({ entry, picture: p, restriction, banlist, busy, actions, change }: {
  entry: Entry; picture?: Picture; restriction?: { label: string; title: string }; banlist: any; busy: string; actions: CardActions;
  change?: { from: number; to: number; stricter: boolean; announced: boolean };
}) {
  const badge = languageBadge(entry.card);
  return (
    <article
      className={`deck-card ${entry.disabled ? "card-disabled" : ""} ${restriction ? "card-restricted" : ""}`}
      draggable={!busy}
      onDragStart={(e) => actions.startDrag(e, { kind: "entry", key: entry.key })}
      onDragEnd={actions.finishDrag}
    >
      <button className="card-visual" aria-label={`Modifier l’illustration de ${entry.card.name}`} disabled={!!busy} onClick={() => actions.edit(entry)}>
        {p?.result ? (
          <img src={p.result.url} alt={entry.card.name} draggable={false} />
        ) : (
          <div className="card-placeholder">
            {p?.error ? (
              <>
                <CircleHelp size={24} />
                <span>Rendu à vérifier</span>
              </>
            ) : (
              <>
                <LoaderCircle className="spin" size={24} />
                <span>Composition…</span>
              </>
            )}
          </div>
        )}
        <span className="edit-overlay">
          <ZoomIn size={15} />
          Illustration et détails
        </span>
      </button>
      <div className="card-caption">
        <h3 title={entry.card.name}>{entry.card.name}</h3>
        <div className="card-status-row">
          {entry.disabled && <small title="Carte désactivée : exclue des PDF et de l’impression">Hors PDF</small>}
          <BanBadge card={entry.card} list={banlist} />
          {change && (
            <span
              className={`ban-change-chip ${change.stricter ? "stricter" : ""}`}
              role="note"
              title={`${change.announced ? "Changement annoncé (non officiel)" : "Prochaine liste officielle"} : ${STATUS_LABELS[change.from]} → ${STATUS_LABELS[change.to]}`}
              aria-label={`${change.announced ? "Changement annoncé" : "Prochaine liste"} : ${STATUS_LABELS[change.from]} devient ${STATUS_LABELS[change.to]}`}
            >
              {SHORT[change.from]} → {SHORT[change.to]}
            </span>
          )}
          {restriction && (
            <span className="restriction-warning" role="note" title={restriction.title} aria-label={restriction.title}>
              {restriction.label}
            </span>
          )}
          {badge && (
            <span className="language-tag" role="note" title={badge.title} aria-label={badge.title}>
              {badge.label}
            </span>
          )}
          {entry.card.translationNotice && <small title={entry.card.translationNotice}>Traduction FR provisoire · non officielle</small>}
        </div>
        <div>
          <Quantity value={entry.quantity} onChange={(n) => actions.quantity(entry.key, n)} name={entry.card.name} disabled={!!busy} />
          <button className="icon-button remove" aria-label={`Supprimer ${entry.card.name}`} disabled={!!busy} onClick={() => actions.remove(entry)}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      {p?.error && (
        <div className="card-error">
          <p>{p.error}</p>
          <button className="text-button" onClick={actions.retry}>
            Réessayer
          </button>
        </div>
      )}
    </article>
  );
});

export function DeckSections(props: any) {
  const { dropSection, setDropSection, dragging, busy, dropCard, entries, latestPicture, restrictionWarnings, banlist, banChanges, searchInput, q, search, deckView, setDeckView } = props;
  // Stable callbacks reading the latest props, so memoized cards are not re-rendered.
  const latest = useRef(props);
  latest.current = props;
  const actions = useRef<CardActions>({
    edit: (entry) => latest.current.setEditor(entry),
    remove: (entry) => latest.current.removeEntry(entry),
    quantity: (key, n) => latest.current.quantity(key, n),
    retry: () => latest.current.setRenderRevision((n: number) => n + 1),
    startDrag: (event, payload) => latest.current.startDrag(event, payload),
    finishDrag: () => latest.current.finishDrag(),
  }).current;
  const disabledCount = entries.filter((e: Entry) => e.disabled).length;
  const focusSearch = useCallback(() => {
    searchInput.current?.focus();
    if (!q) search("dragon");
  }, [searchInput, q, search]);
  return (
    <div className="deck-sections">
      <div className="section-toolbar">
        <p className="section-help">
          Glisser-déposer entre les sections{" "}
          <OptionHelp name="Déplacer les cartes">
            Glissez une carte depuis la recherche ou entre les sections. Tous ses exemplaires suivent. Au clavier ou sur mobile, cliquez sur la carte et changez « Section du deck ». Une carte supprimée peut être rétablie avec « Annuler » ou Ctrl+Z.
          </OptionHelp>
        </p>
        <div className="section-view-options">
          <label>
            <span>Trier par</span>
            <select aria-label="Trier les cartes par" value={deckView.sort} onChange={(e) => setDeckView({ ...deckView, sort: e.target.value })}>
              {Object.entries(SORT_ORDERS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label as string}
                </option>
              ))}
            </select>
          </label>
          {disabledCount > 0 && (
            <label className="checkbox">
              <input type="checkbox" checked={deckView.hideDisabled} onChange={(e) => setDeckView({ ...deckView, hideDisabled: e.target.checked })} />
              <span>Masquer les désactivées ({disabledCount})</span>
            </label>
          )}
        </div>
      </div>
      {SECTIONS.map((section) => {
        const limit = sectionLimitWarning(entries, section);
        return (
          <section
            key={section}
            aria-label={sectionTitle(section)}
            data-section={section}
            className={`deck-section ${dropSection === section ? "drop-active" : ""}`}
            onDragOver={(e) => {
              if (dragging.current && !busy) {
                e.preventDefault();
                e.dataTransfer.dropEffect = dragging.current.kind === "entry" ? "move" : "copy";
                setDropSection(section);
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropSection(null);
            }}
            onDrop={(e) => dropCard(e, section)}
          >
            <header className="deck-section-heading">
              <h2>{sectionTitle(section)}</h2>
              <span>{sectionCountLabel(entries, section)}</span>
              {limit && (
                <span className="section-limit" role="note" title={limit.title} aria-label={`${limit.label}. ${limit.title}`}>
                  {limit.label}
                </span>
              )}
            </header>
            <div className="cards-grid">
              {entriesForSection(entries, section, deckView).map((entry: Entry) => (
                <DeckCard
                  key={entry.key}
                  entry={entry}
                  picture={latestPicture(entry)}
                  restriction={restrictionWarnings.get(entry.key)}
                  banlist={banlist}
                  busy={busy}
                  actions={actions}
                  change={banChanges?.get(entry.key)}
                />
              ))}
              <button className="add-card-tile" disabled={!!busy} onClick={focusSearch}>
                <Plus size={27} />
                <span>Ajouter ou déposer une carte</span>
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
}
