import React from "react";
import { Search, Plus, X, FileText, ChevronLeft, ChevronRight, LoaderCircle, RotateCcw } from "lucide-react";
import { frameLabel } from "../../domain.mjs";

import { chooseLanguage } from "../../card-language.mjs";



import { BanBadge, Quantity } from "../components";

import { searchable } from "../api";


export function SearchPanel({ q, search, setCompletions, setCompletionOpen, setCompletionIndex, completions, completionIndex, completeName, showCompletions, completionApproximate, searchInput, catalogInfo, catalogRefreshing, refreshCatalog, busy, setDialog, setImportErrors, searchWarning, searchBusy, searchError, setSearchRevision, results, approximateSearch, totalResults, startDrag, finishDrag, setReadingCard, banlist, searchQuantities, setSearchQuantities, addCard, offset, setOffset }: any) {
  return (
        <aside className="search-panel">
          <div className="panel-heading">
            <h2>Ajouter des cartes</h2>
            <span className="language-tag">FR</span>
          </div>
          <div className="autocomplete-container" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setCompletionOpen(false);}}>
          <div className="searchbox">
            <Search size={18} />
            <input
              ref={searchInput}
              value={q}
              onChange={(e) => {setCompletions([]);search(e.target.value);setCompletionOpen(true);setCompletionIndex(-1);}}
              onFocus={()=>setCompletionOpen(true)}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showCompletions}
              aria-controls={showCompletions?'card-name-suggestions':undefined}
              aria-activedescendant={showCompletions&&completionIndex>=0?`card-name-suggestion-${completionIndex}`:undefined}
              autoComplete="off"
              onKeyDown={e=>{
                if(e.nativeEvent.isComposing)return;
                if(e.key==='Escape'){setCompletionOpen(false);setCompletionIndex(-1);return;}
                if((e.key==='ArrowDown'||e.key==='ArrowUp')&&completions.length){
                  e.preventDefault();setCompletionOpen(true);
                  setCompletionIndex(i=>e.key==='ArrowDown'?(i+1)%completions.length:(i<=0?completions.length-1:i-1));
                }else if(e.key==='Enter'&&showCompletions&&completionIndex>=0&&completionIndex<completions.length){
                  e.preventDefault();completeName(completions[completionIndex].name);
                }
              }}
              placeholder="Nom FR / EN, archétype, numéro…"
              aria-label="Rechercher une carte"
            />
            {q && (
              <button
                onClick={() => {search("");setCompletions([]);setCompletionOpen(false);}}
                aria-label="Effacer la recherche"
              >
                <X size={15} />
              </button>
            )}
          </div>
          {showCompletions&&<div className="name-completions">
            <small>{completionApproximate?'Noms proches':'Suggestions de noms'}</small>
            <ul id="card-name-suggestions" role="listbox" aria-label="Suggestions de noms de cartes">
              {completions.map((card,i)=><li key={card.id} id={`card-name-suggestion-${i}`} role="option" aria-selected={completionIndex===i}
                onMouseDown={e=>e.preventDefault()} onMouseEnter={()=>setCompletionIndex(i)} onClick={()=>completeName(card.name)}>
                <span>{card.name}</span>{card.name_en&&card.name_en!==card.name&&<small>{card.name_en}</small>}
              </li>)}
            </ul>
          </div>}
          </div>
          <p className="search-hint">
            Les accents et les majuscules sont facultatifs.
          </p>
          <div className="catalog-status" aria-live="polite">
            <span>
              {catalogInfo?.total
                ? `${catalogInfo.total.toLocaleString("fr-FR")} cartes indexées`
                : catalogInfo?.state === "error"
                  ? "Catalogue indisponible"
                  : "Chargement du catalogue…"}
            </span>
            {catalogInfo?.updatedAt && (
              <small>
                Mis à jour le{" "}
                {new Date(catalogInfo.updatedAt).toLocaleString("fr-FR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                · contrôle automatique quotidien
              </small>
            )}
            {(catalogInfo?.error || !!catalogInfo?.warnings?.length) && (
              <small
                className="catalog-warning"
                title={[catalogInfo.error, ...(catalogInfo.warnings || [])]
                  .filter(Boolean)
                  .join("\n")}
              >
                {catalogInfo.error
                  ? catalogInfo.total
                    ? "Actualisation indisponible : dernier catalogue conservé."
                    : "Vérifiez votre connexion, puis actualisez le catalogue."
                  : "Une source est indisponible : dernières traductions conservées."}
              </small>
            )}
            <button
              className="button subtle"
              onClick={refreshCatalog}
              disabled={
                catalogRefreshing || catalogInfo?.state === "refreshing"
              }
            >
              <RotateCcw
                size={13}
                className={
                  catalogRefreshing || catalogInfo?.state === "refreshing"
                    ? "spin"
                    : ""
                }
              />
              {catalogRefreshing || catalogInfo?.state === "refreshing"
                ? "Actualisation…"
                : "Actualiser le catalogue"}
            </button>
          </div>
          <button
            className="button import-button"
            disabled={!!busy}
            onClick={() => {
              setDialog("import");
              setImportErrors([]);
            }}
          >
            <FileText size={16} />
            Coller une liste de cartes
          </button>
          <div className="search-results" aria-live="polite">
            {searchWarning && (
              <p className="catalog-warning">{searchWarning}</p>
            )}
            {searchBusy ? (
              <div className="search-feedback">
                <LoaderCircle className="spin" size={22} />
                <p>Recherche dans le catalogue français…</p>
                <small>
                  Le premier chargement peut prendre quelques instants.
                </small>
              </div>
            ) : searchError ? (
              <div className="search-feedback error">
                <p>{searchError}</p>
                <button
                  className="button secondary"
                  onClick={() => setSearchRevision((r) => r + 1)}
                >
                  Réessayer
                </button>
              </div>
            ) : !searchable(q) ? (
              <></>
            ) : results.length === 0 ? (
              <div className="search-feedback">
                <Search size={24} />
                <h3>Aucune carte trouvée</h3>
                <p>
                  Essayez le nom anglais, l’archétype ou le numéro de la carte.
                  Vous pouvez aussi actualiser le catalogue ci-dessus.
                </p>
              </div>
            ) : (
              <>
                <p className="result-count">
                  {approximateSearch && 'Résultats proches · '}
                  {totalResults} carte{totalResults > 1 ? "s" : ""} trouvée
                  {totalResults > 1 ? "s" : ""}
                </p>
                {results.map((card) => (
                  <article className="result" key={card.id} draggable={!busy} onDragStart={e=>startDrag(e,{kind:'search',card:card.translationError?chooseLanguage(card,'en'):card,quantity:searchQuantities[card.id]||1})} onDragEnd={finishDrag} title={card.translationError?'Glisser pour ajouter en anglais original (français indisponible)':'Glisser vers Main, Extra ou Side'}>
                    <button className="result-read-image" aria-label={`Lire ${card.name}`} onClick={()=>setReadingCard(card)}>
                    <img
                      draggable={false}
                      src={`/api/images/${card.card_images[0]?.id}`}
                      alt=""
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.visibility = "hidden";
                      }}
                    />
                    </button>
                    <div>
                      <h3><button className="result-read-name" onClick={()=>setReadingCard(card)}>{card.name}</button></h3>
                      <BanBadge card={card} list={banlist}/>
                      {card.name_en && card.name_en !== card.name && (
                        <small className="result-alias">{card.name_en}</small>
                      )}
                      {card.translationError && (
                        <small className="catalog-warning">
                          Traduction FR indisponible : ajout possible en anglais original.
                        </small>
                      )}
                      <span
                        className={`type-label ${card.frameType?.split("_")[0]}`}
                        title={
                          card.textSource
                            ? `Texte français : ${card.textSource}`
                            : undefined
                        }
                      >
                        {frameLabel(card)}
                      </span>
                      <div className="result-actions">
                        <Quantity
                          value={searchQuantities[card.id] || 1}
                          onChange={(n) =>
                            setSearchQuantities({
                              ...searchQuantities,
                              [card.id]: n,
                            })
                          }
                          name={card.name}
                          disabled={!!busy}
                        />
                        <button
                          className="add-button"
                          disabled={!!busy}
                          title={card.translationError?'Ajouter en anglais original':undefined}
                          aria-label={`Ajouter ${card.name}${card.translationError?' en anglais original':''} au deck`}
                          onClick={() =>
                            addCard(card.translationError?chooseLanguage(card,'en'):card, searchQuantities[card.id] || 1)
                          }
                        >
                          {card.translationError?'EN':<Plus size={16} />}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
                {totalResults > 40 && (
                  <div className="pagination">
                    <button
                      disabled={!offset}
                      onClick={() => setOffset(offset - 40)}
                      aria-label="Résultats précédents"
                    >
                      <ChevronLeft size={17} />
                    </button>
                    <span>
                      {offset + 1}–{Math.min(offset + 40, totalResults)}
                    </span>
                    <button
                      disabled={offset + 40 >= totalResults}
                      onClick={() => setOffset(offset + 40)}
                      aria-label="Résultats suivants"
                    >
                      <ChevronRight size={17} />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="source-credit">
            Données et illustrations{" "}
            <a
              href="https://ygoprodeck.com/api-guide.php"
              target="_blank"
              rel="noreferrer"
            >
              YGOPRODeck
            </a>
          </div>
        </aside>
  );
}
