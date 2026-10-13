import React from "react";
import { Plus, LoaderCircle, Trash2, CircleHelp, ZoomIn } from "lucide-react";

import { SECTIONS } from "../../deck-transfer.mjs";
import { languageBadge } from "../../card-language.mjs";
import { sectionTitle, entriesForSection, sectionCountLabel } from "../../deck-sections.mjs";

import type { Entry } from "../../render";
import { BanBadge, OptionHelp, Quantity } from "../components";




export function DeckSections({ dropSection, setDropSection, dragging, busy, dropCard, entries, latestPicture, restrictionWarnings, startDrag, finishDrag, setEditor, banlist, quantity, setEntries, setRenderRevision, searchInput, q, search }: any) {
  return (
            <div className="deck-sections">
              <p className="section-help">Glisser-déposer entre les sections <OptionHelp name="Déplacer les cartes">Glissez une carte depuis la recherche ou entre les sections. Tous ses exemplaires suivent. Au clavier ou sur mobile, cliquez sur la carte et changez « Section du deck ».</OptionHelp></p>
              {SECTIONS.map(section=><section key={section} aria-label={sectionTitle(section)} className={`deck-section ${dropSection===section?'drop-active':''}`} onDragOver={e=>{if(dragging.current&&!busy){e.preventDefault();e.dataTransfer.dropEffect=dragging.current.kind==='entry'?'move':'copy';setDropSection(section);}}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setDropSection(null);}} onDrop={e=>dropCard(e,section)}>
              <header className="deck-section-heading"><h2>{sectionTitle(section)}</h2><span>{sectionCountLabel(entries,section)}</span></header>
              <div className="cards-grid">
              {entriesForSection(entries,section).map((entry:Entry) => {
                const p = latestPicture(entry);
                const restriction=restrictionWarnings.get(entry.key);
                return (
                  <article className={`deck-card ${entry.disabled?'card-disabled':''} ${restriction?'card-restricted':''}`} key={entry.key} draggable={!busy} onDragStart={e=>startDrag(e,{kind:'entry',key:entry.key})} onDragEnd={finishDrag}>
                    <button
                      className="card-visual"
                      aria-label={`Modifier l’illustration de ${entry.card.name}`}
                      disabled={!!busy}
                      onClick={() => setEditor(entry)}
                    >
                      {p?.result ? (
                        <img src={p.result.url} alt={entry.card.name} draggable={false}/>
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
                      <BanBadge card={entry.card} list={banlist}/>
                      {restriction && <span className="restriction-warning" role="note" title={restriction.title} aria-label={restriction.title}>{restriction.label}</span>}
                      {languageBadge(entry.card) && <span className="language-tag" role="note" title={languageBadge(entry.card)!.title} aria-label={languageBadge(entry.card)!.title}>{languageBadge(entry.card)!.label}</span>}
                      {entry.card.translationNotice && <small title={entry.card.translationNotice}>Traduction FR provisoire · non officielle</small>}
                      </div>
                      <div>
                        <Quantity
                          value={entry.quantity}
                          onChange={(n) => quantity(entry.key, n)}
                          name={entry.card.name}
                          disabled={!!busy}
                        />
                        <button
                          className="icon-button remove"
                          aria-label={`Supprimer ${entry.card.name}`}
                          disabled={!!busy}
                          onClick={() =>
                            setEntries(
                              entries.filter((e) => e.key !== entry.key),
                            )
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    {p?.error && (
                      <div className="card-error">
                        <p>{p.error}</p>
                        <button
                          className="text-button"
                          onClick={() => setRenderRevision((n) => n + 1)}
                        >
                          Réessayer
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
              <button
                className="add-card-tile"
                disabled={!!busy}
                onClick={() => {
                  searchInput.current?.focus();
                  if (!q) search("dragon");
                }}
              >
                <Plus size={27} />
                <span>Ajouter ou déposer une carte</span>
              </button>
              </div>
              </section>)}
            </div>
  );
}
