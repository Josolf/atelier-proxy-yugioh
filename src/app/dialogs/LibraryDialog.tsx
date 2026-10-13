import React from "react";
import { Plus, Download, Layers3, ChevronRight, Trash2, FolderOpen, GitCompare } from "lucide-react";

import { Dialog } from "../components";
import { BackupsSection } from "../BackupsSection";

export function LibraryDialog({ compareSelected, selectionEditor, busy, setDialog, showTransfer, newDeck, newDeckName, setNewDeckName, settings, exportDeckIds, setExportDeckIds, libraryDecks, exportSelectedDecks, shareDecks, libraryError, setLibraryError, exportSelections, editExportSelection, switchDeck, deckId, deckAction, setDeckAction, manageDeck, renameValue, setRenameValue }: any) {
  return (
        <Dialog
          title="Mes decks"
          onClose={() => {
            if (!busy) setDialog(null);
          }}
          wide
        >
          <div className="library-body">
            <button className="button secondary" disabled={!!busy} onClick={showTransfer}><FolderOpen size={17}/>Importer un fichier ou un lien</button>
            <p className="muted">
              Vos decks sont enregistrés sur ce PC. Renommez ou supprimez-les
              ici ; les cartes et illustrations sont sauvegardées
              automatiquement.
            </p>
            <form
              className="library-create"
              onSubmit={(e) => {
                e.preventDefault();
                newDeck();
              }}
            >
              <label>
                Nom du nouveau deck
                <input
                  aria-label="Nom du nouveau deck"
                  maxLength={80}
                  value={newDeckName}
                  disabled={!!busy}
                  onChange={(e) => setNewDeckName(e.target.value)}
                />
              </label>
              <button
                className="button primary"
                disabled={!!busy}
                type="submit"
              >
                <Plus size={17} />
                Créer un deck
              </button>
              <button
                className="button secondary"
                type="button"
                disabled={!!busy}
                onClick={() => newDeck(true)}
              >
                Dupliquer le deck actuel
              </button>
            </form>
            <div className="library-list">
              <div className="multi-export">
                <strong>Exporter ou partager plusieurs decks</strong>
                <p>Cochez les decks dans l’ordre souhaité. Les pages sont complétées à la suite, sans page de séparation. Les réglages du deck ouvert s’appliquent à tout le PDF : {settings.dpi} ppp, fond perdu {settings.bleed} mm, {settings.duplex ? 'recto-verso' : 'recto seul'}.</p>
                {exportDeckIds.length > 0 && <ol>{exportDeckIds.map(id => <li key={id}>{libraryDecks.find(d => d.id === id)?.name}</li>)}</ol>}
                <button className="button primary" disabled={!!busy || !exportDeckIds.length} onClick={exportSelectedDecks}><Download size={17} />Exporter la sélection en PDF</button>
                <button className="button secondary" disabled={!!busy || !exportDeckIds.length} onClick={()=>shareDecks(exportDeckIds)}><Download size={17}/>Partager la sélection (fichier léger)</button>
                <button className="button secondary" disabled={!!busy || exportDeckIds.length !== 2} title={exportDeckIds.length !== 2 ? "Cochez exactement deux decks" : undefined} onClick={compareSelected}><GitCompare size={17}/>Comparer les 2 decks cochés</button>
                <p>Le partage conserve cartes, quantités, sections, illustrations choisies, recadrages et réglages. Les images personnelles sont incluses et peuvent augmenter son poids. Aucun PDF ni image standard n’est ajouté.</p>
                {busy && <p role="status">{busy}</p>}
              </div>
              {libraryError && <p role="alert">{libraryError}</p>}
              {libraryDecks.map((deck) => (
                <div className="library-item" key={deck.id}>
                  <button className="button secondary" disabled={!!busy} aria-label={`Choisir les cartes à exporter de ${deck.name}`} onClick={()=>editExportSelection(deck.id)}>{exportSelections[deck.id]!=null?'Sélection personnalisée · modifier':'Deck entier · choisir les cartes'}</button>
                  <label className="multi-deck-select">
                    <input type="checkbox" disabled={!!busy} checked={exportDeckIds.includes(deck.id)} onChange={e => setExportDeckIds(ids => e.target.checked ? [...ids, deck.id] : ids.filter(id => id !== deck.id))} />
                    Sélectionner ce deck{exportDeckIds.includes(deck.id) ? ` · position ${exportDeckIds.indexOf(deck.id) + 1}` : ''}
                  </label>
                  <button
                    className="library-deck"
                    key={deck.id}
                    disabled={!!busy}
                    onClick={() => switchDeck(deck.id)}
                    aria-label={`Ouvrir le deck ${deck.name}`}
                  >
                    <Layers3 size={26} />
                    <span>
                      <strong>{deck.name || "Sans titre"}</strong>
                      <small>
                        {deck.count} carte{deck.count !== 1 ? "s" : ""} ·
                        Modifié le{" "}
                        {new Date(deck.updatedAt).toLocaleString("fr-FR")}
                      </small>
                    </span>
                    {deck.id === deckId ? (
                      <span className="language-tag">Ouvert</span>
                    ) : (
                      <ChevronRight size={18} />
                    )}
                  </button>
                  {deckAction?.id === deck.id ? (
                    <form
                      className="library-actions"
                      onSubmit={(e) => {
                        e.preventDefault();
                        manageDeck(deck);
                      }}
                    >
                      {deckAction.kind === "rename" ? (
                        <label>
                          Nouveau nom
                          <input
                            autoFocus
                            aria-label="Nouveau nom du deck"
                            maxLength={80}
                            required
                            value={renameValue}
                            disabled={!!busy}
                            onChange={(e) => setRenameValue(e.target.value)}
                          />
                        </label>
                      ) : (
                        <p>
                          Supprimer définitivement « {deck.name} » et ses cartes
                          ?
                          {libraryDecks.length === 1
                            ? " Un nouveau deck vide sera ouvert."
                            : ""}
                        </p>
                      )}
                      <button
                        className="button primary"
                        type="submit"
                        disabled={
                          !!busy ||
                          (deckAction.kind === "rename" && !renameValue.trim())
                        }
                      >
                        {deckAction.kind === "rename"
                          ? "Enregistrer"
                          : "Confirmer la suppression"}
                      </button>
                      <button
                        className="button secondary"
                        type="button"
                        disabled={!!busy}
                        onClick={() => setDeckAction(null)}
                      >
                        Annuler
                      </button>
                    </form>
                  ) : (
                    <div className="library-actions">
                      <button
                        className="button secondary"
                        disabled={!!busy}
                        onClick={() => {
                          setRenameValue(deck.name);
                          setLibraryError("");
                          setDeckAction({ id: deck.id, kind: "rename" });
                        }}
                      >
                        Renommer
                      </button>
                      <button
                        className="button secondary"
                        disabled={!!busy}
                        onClick={() => {
                          setLibraryError("");
                          setDeckAction({ id: deck.id, kind: "delete" });
                        }}
                      >
                        <Trash2 size={16} />
                        Supprimer
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <BackupsSection busy={busy} />
          </div>
          <footer>
            <button
              className="button secondary"
              disabled={!!busy}
              onClick={() => setDialog(null)}
            >
              Fermer
            </button>
          </footer>
        </Dialog>
  );
}
