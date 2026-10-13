import React, { useEffect, useRef, useState } from "react";
import { Search, Plus, X, FileText, LoaderCircle, RotateCcw, Star, SlidersHorizontal } from "lucide-react";
import { frameLabel } from "../../domain.mjs";
import { ATTRIBUTE_LABELS } from "../../deck-stats.mjs";
import type { CardData } from "../../render";
import { BanBadge, Quantity } from "../components";
import { addable } from "../api";
import { hasActiveFilters, type CardSearch } from "../useCardSearch";


export function FavoriteButton({ card, favorite, onToggle }: { card: CardData; favorite: boolean; onToggle: (card: CardData) => void }) {
  return (
    <button
      className={`favorite-button ${favorite ? "active" : ""}`}
      aria-pressed={favorite}
      aria-label={favorite ? `Retirer ${card.name} des favoris` : `Ajouter ${card.name} aux favoris`}
      title={favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
      onClick={() => onToggle(card)}
    >
      <Star size={15} fill={favorite ? "currentColor" : "none"} />
    </button>
  );
}

function ResultCard({ card, busy, quantity, setQuantity, addCard, startDrag, finishDrag, onRead, banlist, favorite, toggleFavorite }: any) {
  return (
    <article
      className="result"
      draggable={!busy}
      onDragStart={(e) => startDrag(e, { kind: "search", card: addable(card), quantity })}
      onDragEnd={finishDrag}
      title={card.translationError ? "Glisser pour ajouter en anglais original (français indisponible)" : "Glisser vers Main, Extra ou Side"}
    >
      <button className="result-read-image" aria-label={`Lire ${card.name}`} onClick={() => onRead(card)}>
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
        <h3>
          <button className="result-read-name" onClick={() => onRead(card)}>
            {card.name}
          </button>
        </h3>
        <BanBadge card={card} list={banlist} />
        {card.name_en && card.name_en !== card.name && <small className="result-alias">{card.name_en}</small>}
        {card.translationError && (
          <small className="catalog-warning">Traduction FR indisponible : ajout possible en anglais original.</small>
        )}
        <span
          className={`type-label ${card.frameType?.split("_")[0]}`}
          title={card.textSource ? `Texte français : ${card.textSource}` : undefined}
        >
          {frameLabel(card)}
        </span>
        <div className="result-actions">
          <Quantity value={quantity} onChange={setQuantity} name={card.name} disabled={!!busy} toAdd />
          <button
            className="add-button"
            disabled={!!busy}
            title={card.translationError ? "Ajouter en anglais original" : undefined}
            aria-label={`Ajouter ${card.name}${card.translationError ? " en anglais original" : ""} au deck`}
            onClick={() => addCard(addable(card), quantity)}
          >
            {card.translationError ? "EN" : <Plus size={16} />}
          </button>
          <FavoriteButton card={card} favorite={favorite} onToggle={toggleFavorite} />
        </div>
      </div>
    </article>
  );
}

const LEVELS = Array.from({ length: 14 }, (_, n) => n);
function SearchFilters({ search }: { search: CardSearch }) {
  const f = search.filters;
  const set = (key: string, value: string) => search.setFilters({ ...f, [key]: value || undefined });
  return (
    <div className="search-filters" role="group" aria-label="Filtres de recherche">
      <SlidersHorizontal size={14} aria-hidden="true" />
      <select aria-label="Catégorie de carte" value={f.category || ""} onChange={(e) => set("category", e.target.value)}>
        <option value="">Toutes catégories</option>
        <option value="monster">Monstres</option>
        <option value="spell">Magies</option>
        <option value="trap">Pièges</option>
        <option value="extra">Extra Deck</option>
      </select>
      <select aria-label="Attribut" value={f.attribute || ""} disabled={f.category === "spell" || f.category === "trap"} onChange={(e) => set("attribute", e.target.value)}>
        <option value="">Tous attributs</option>
        {Object.entries(ATTRIBUTE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <select aria-label="Niveau, Rang ou Lien" value={f.level || ""} disabled={f.category === "spell" || f.category === "trap"} onChange={(e) => set("level", e.target.value)}>
        <option value="">Niv. / Rang / Lien</option>
        {LEVELS.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      {hasActiveFilters(f) && (
        <button className="text-button" onClick={() => search.setFilters({})}>
          Réinitialiser
        </button>
      )}
    </div>
  );
}

// Name suggestions while typing; the full search remains available if they fail.
function useCompletions(q: string, revision: number) {
  const [completions, setCompletions] = useState<{ id: number; name: string; name_en?: string }[]>([]);
  const [approximate, setApproximate] = useState(false);
  useEffect(() => {
    setCompletions([]);
    if (q.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/cards/autocomplete?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then(async (r) => {
          if (!r.ok) throw Error("Suggestions indisponibles");
          return r.json();
        })
        .then((r) => {
          if (!controller.signal.aborted) {
            setCompletions(r.data);
            setApproximate(!!r.approximate);
          }
        })
        .catch(() => {});
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, revision]);
  return { completions, approximate, clear: () => setCompletions([]) };
}

export function SearchPanel({ search, searchInput, catalogInfo, catalogRefreshing, refreshCatalog, busy, onPasteList, startDrag, finishDrag, onRead, banlist, addCard, favorites, toggleFavorite, favoriteCards, recentCards }: any) {
  const { q } = search as CardSearch;
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  const { completions, approximate, clear } = useCompletions(q, search.revision);
  const showCompletions = open && completions.length > 0;
  const sentinel = useRef<HTMLDivElement>(null);
  function completeName(name: string) {
    search.search(name);
    setOpen(false);
    setIndex(-1);
    searchInput.current?.focus();
  }
  // Load the next page when the end of the list becomes visible.
  useEffect(() => {
    const node = sentinel.current;
    if (!node) return;
    const observer = new IntersectionObserver((items) => {
      if (items.some((i) => i.isIntersecting)) search.loadMore();
    }, { rootMargin: "300px" });
    observer.observe(node);
    return () => observer.disconnect();
  });
  const row = (card: CardData) => (
    <ResultCard
      key={card.id}
      card={card}
      busy={busy}
      quantity={quantities[card.id] || 1}
      setQuantity={(n: number) => setQuantities((all) => ({ ...all, [card.id]: n }))}
      addCard={addCard}
      startDrag={startDrag}
      finishDrag={finishDrag}
      onRead={onRead}
      banlist={banlist}
      favorite={favorites.has(card.id)}
      toggleFavorite={toggleFavorite}
    />
  );
  return (
    <aside className="search-panel">
      <div className="panel-heading">
        <h2>Ajouter des cartes</h2>
        <span className="language-tag">FR</span>
      </div>
      <div
        className="autocomplete-container"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
        }}
      >
        <div className="searchbox">
          <Search size={18} />
          <input
            ref={searchInput}
            value={q}
            onChange={(e) => {
              clear();
              search.search(e.target.value);
              setOpen(true);
              setIndex(-1);
            }}
            onFocus={() => setOpen(true)}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showCompletions}
            aria-controls={showCompletions ? "card-name-suggestions" : undefined}
            aria-activedescendant={showCompletions && index >= 0 ? `card-name-suggestion-${index}` : undefined}
            autoComplete="off"
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Escape") {
                setOpen(false);
                setIndex(-1);
                return;
              }
              if ((e.key === "ArrowDown" || e.key === "ArrowUp") && completions.length) {
                e.preventDefault();
                setOpen(true);
                setIndex((i) => (e.key === "ArrowDown" ? (i + 1) % completions.length : i <= 0 ? completions.length - 1 : i - 1));
              } else if (e.key === "Enter" && showCompletions && index >= 0 && index < completions.length) {
                e.preventDefault();
                completeName(completions[index].name);
              }
            }}
            placeholder="Nom FR / EN, archétype, numéro…"
            aria-label="Rechercher une carte"
          />
          {q && (
            <button
              onClick={() => {
                search.search("");
                clear();
                setOpen(false);
              }}
              aria-label="Effacer la recherche"
            >
              <X size={15} />
            </button>
          )}
        </div>
        {showCompletions && (
          <div className="name-completions">
            <small>{approximate ? "Noms proches" : "Suggestions de noms"}</small>
            <ul id="card-name-suggestions" role="listbox" aria-label="Suggestions de noms de cartes">
              {completions.map((card, i) => (
                <li
                  key={card.id}
                  id={`card-name-suggestion-${i}`}
                  role="option"
                  aria-selected={index === i}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => completeName(card.name)}
                >
                  <span>{card.name}</span>
                  {card.name_en && card.name_en !== card.name && <small>{card.name_en}</small>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <SearchFilters search={search} />
      <p className="search-hint">Les accents et les majuscules sont facultatifs. Les filtres seuls parcourent tout le catalogue.</p>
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
          <small className="catalog-warning" title={[catalogInfo.error, ...(catalogInfo.warnings || [])].filter(Boolean).join("\n")}>
            {catalogInfo.error
              ? catalogInfo.total
                ? "Actualisation indisponible : dernier catalogue conservé."
                : "Vérifiez votre connexion, puis actualisez le catalogue."
              : "Une source est indisponible : dernières traductions conservées."}
          </small>
        )}
        <button className="button subtle" onClick={refreshCatalog} disabled={catalogRefreshing || catalogInfo?.state === "refreshing"}>
          <RotateCcw size={13} className={catalogRefreshing || catalogInfo?.state === "refreshing" ? "spin" : ""} />
          {catalogRefreshing || catalogInfo?.state === "refreshing" ? "Actualisation…" : "Actualiser le catalogue"}
        </button>
      </div>
      <button className="button import-button" disabled={!!busy} onClick={onPasteList}>
        <FileText size={16} />
        Coller une liste de cartes
      </button>
      <div className="search-results" aria-live="polite">
        {search.warning && <p className="catalog-warning">{search.warning}</p>}
        {search.busy ? (
          <div className="search-feedback">
            <LoaderCircle className="spin" size={22} />
            <p>Recherche dans le catalogue français…</p>
            <small>Le premier chargement peut prendre quelques instants.</small>
          </div>
        ) : search.error && !search.results.length ? (
          <div className="search-feedback error">
            <p>{search.error}</p>
            <button className="button secondary" onClick={search.retry}>
              Réessayer
            </button>
          </div>
        ) : !search.active ? (
          <>
            {favoriteCards.length > 0 && (
              <section className="quick-list" aria-label="Cartes favorites">
                <h3 className="quick-list-title">
                  <Star size={14} /> Favoris
                </h3>
                {favoriteCards.map(row)}
              </section>
            )}
            {recentCards.length > 0 && (
              <section className="quick-list" aria-label="Cartes ajoutées récemment">
                <h3 className="quick-list-title">Ajoutées récemment</h3>
                {recentCards.map(row)}
              </section>
            )}
            {!favoriteCards.length && !recentCards.length && (
              <p className="fine quick-list-empty">
                Vos cartes favorites (étoile) et les dernières cartes ajoutées apparaîtront ici.
              </p>
            )}
          </>
        ) : search.results.length === 0 ? (
          <div className="search-feedback">
            <Search size={24} />
            <h3>Aucune carte trouvée</h3>
            <p>
              Essayez le nom anglais, l’archétype ou le numéro de la carte, ou
              élargissez les filtres. Vous pouvez aussi actualiser le catalogue ci-dessus.
            </p>
          </div>
        ) : (
          <>
            <p className="result-count">
              {search.approximate && "Résultats proches · "}
              {search.total} carte{search.total > 1 ? "s" : ""} trouvée{search.total > 1 ? "s" : ""}
            </p>
            {search.results.map(row)}
            {search.results.length < search.total && (
              <div ref={sentinel} className="load-more">
                {search.error ? (
                  <button className="button secondary" onClick={search.retry}>
                    Réessayer le chargement
                  </button>
                ) : (
                  <button className="text-button" disabled={search.loadingMore} onClick={search.loadMore}>
                    {search.loadingMore ? <LoaderCircle className="spin" size={14} /> : null}
                    {search.loadingMore ? "Chargement…" : `Afficher plus (${search.results.length} sur ${search.total})`}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <div className="source-credit">
        Données et illustrations{" "}
        <a href="https://ygoprodeck.com/api-guide.php" target="_blank" rel="noreferrer">
          YGOPRODeck
        </a>
      </div>
    </aside>
  );
}
