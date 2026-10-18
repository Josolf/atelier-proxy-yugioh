import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search, X, Compass, Trophy, User, Calendar, ExternalLink, Download, Copy, Check, LoaderCircle,
  ShieldCheck, ShieldAlert, ShieldQuestion, Gamepad2, Ban, ArrowLeft, Layers3, Eye,
} from "lucide-react";
import { sectionsToYdke } from "../../deck-export.mjs";
import { sectionTitle } from "../../deck-sections.mjs";
import { Dialog, OptionHelp } from "../components";
import { useStoredState } from "../useStoredState";
import { CardPreview } from "../CardPreview";
import type { CardData } from "../../render";
import { useDeckBrowser, sourcesFor, type BrowserQuery, type FoundDeck } from "../useDeckBrowser";

const SOURCE_LABELS: Record<string, string> = { ygoprodeck: "YGOPRODeck", mdm: "Master Duel Meta" };
const CATEGORY_LABELS: [string, string][] = [
  ["all", "Tous les decks"],
  ["tournaments", "Tournois (TCG et Master Duel)"],
  ["tcg_meta", "Méta TCG"],
  ["master_duel", "Master Duel"],
  ["ocg", "Tournois OCG"],
  ["genesys", "Genesys"],
  ["casual", "Fun / casual"],
  ["non_meta", "Non méta"],
  ["theorycrafting", "Théorie (nouvelles cartes)"],
  ["anime", "Decks de l’anime"],
  ["goat", "Format Goat"],
  ["edison", "Format Edison"],
];
const SORT_LABELS: [string, string][] = [
  ["new", "Plus récents"],
  ["updated", "Récemment mis à jour"],
  ["old", "Plus anciens"],
  ["views", "Les plus consultés"],
];
const PERIOD_LABELS: [string, string][] = [
  ["any", "Toutes les dates"],
  ["week", "7 derniers jours"],
  ["month", "30 derniers jours"],
  ["quarter", "3 derniers mois"],
  ["year", "12 derniers mois"],
];
export const DEFAULT_QUERY: BrowserQuery = {
  name: "", archetype: "", author: "", cards: [], exclude: [],
  category: "all", sort: "new", period: "any", legality: "any", sources: ["ygoprodeck", "mdm"],
};

const relative = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });
export function since(iso: string | null, approximate = false) {
  if (!iso) return "";
  const days = (Date.parse(iso) - Date.now()) / 86400000;
  const abs = Math.abs(days);
  const text =
    abs < 1 / 24 ? relative.format(Math.round(days * 1440), "minute")
    : abs < 1 ? relative.format(Math.round(days * 24), "hour")
    : abs < 14 ? relative.format(Math.round(days), "day")
    : abs < 60 ? relative.format(Math.round(days / 7), "week")
    : abs < 365 ? relative.format(Math.round(days / 30.44), "month")
    : relative.format(Math.round(days / 365.25), "year");
  return approximate ? text : `${text} (${new Date(iso).toLocaleDateString("fr-FR")})`;
}

function LegalityBadge({ deck, legality }: { deck: FoundDeck; legality: string }) {
  const s = deck.legality.status;
  const next = legality === "next" ? " (prochaine liste)" : "";
  if (s === "legal") return <span className="legality legal" title={`Aucune carte au-dessus de sa limite TCG${next}`}><ShieldCheck size={13} />Conforme TCG{next}</span>;
  if (s === "illegal")
    return (
      <span className="legality illegal" title={deck.legality.issues.map((i) => `${i.name} : ${i.copies} / ${i.limit}`).join("\n")}>
        <ShieldAlert size={13} />
        {deck.legality.issues.length} carte{deck.legality.issues.length > 1 ? "s" : ""} hors limite TCG
      </span>
    );
  if (s === "master-duel") return <span className="legality neutral" title="Ce deck suit la banlist du jeu Master Duel, différente de la liste TCG."><Gamepad2 size={13} />Banlist Master Duel</span>;
  return <span className="legality neutral" title="Certaines cartes ne sont pas identifiées dans le catalogue : statut non vérifié."><ShieldQuestion size={13} />Non vérifié</span>;
}

function DeckTile({ deck, legality, onOpen, selected }: { deck: FoundDeck; legality: string; onOpen: () => void; selected: boolean }) {
  return (
    <button className={`browser-tile ${selected ? "selected" : ""}`} onClick={onOpen} aria-label={`Voir le deck ${deck.name}`}>
      <span className="browser-cover">
        {deck.cover ? <img src={`/api/images/${deck.cover}`} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} /> : <Layers3 size={30} />}
        <span className={`source-badge ${deck.source}`}>{SOURCE_LABELS[deck.source]}</span>
      </span>
      <span className="browser-tile-body">
        <strong title={deck.name}>{deck.name}</strong>
        {deck.event && (
          <small className="browser-event">
            <Trophy size={12} />
            {[deck.event.placement, deck.event.name].filter(Boolean).join(" · ")}
            {deck.event.players ? ` · ${deck.event.players} joueurs` : ""}
          </small>
        )}
        <small>
          {deck.author && (<><User size={12} />{deck.author} · </>)}
          <Calendar size={12} />
          {since(deck.created, true)}
          {deck.updated && deck.updated !== deck.created ? ` · modifié ${since(deck.updated, true)}` : ""}
        </small>
        <small className="browser-counts">
          {deck.category && <span>{deck.category}</span>}
          <span>
            {deck.counts.main} · {deck.counts.extra} · {deck.counts.side}
          </span>
          {deck.views != null && (<span><Eye size={12} />{deck.views.toLocaleString("fr-FR")}</span>)}
        </small>
        <LegalityBadge deck={deck} legality={legality} />
      </span>
    </button>
  );
}

// Card names in French for a found deck, read from the local catalog.
type CardName = { id: number; cardId: number; name: string; name_en?: string; card: CardData };
export type Hovered = { id: number; card: CardData } | null;
function useCardNames(ids: number[]) {
  const [cards, setCards] = useState<Map<number, CardName>>(new Map());
  const key = useMemo(() => [...new Set(ids)].join(","), [ids]);
  useEffect(() => {
    let active = true;
    fetch(`/api/card-names?ids=${key}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list: CardName[]) => active && setCards(new Map(list.map((c) => [c.id, c]))))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [key]);
  return cards;
}

function DeckDetail({ deck, legality, busy, onImport, onClose, onHover }: { deck: FoundDeck; legality: string; busy: string; onImport: (deck: FoundDeck, sections: string[], missingLanguage: string) => void; onClose: () => void; onHover: (card: Hovered) => void }) {
  const [missingLanguage, setMissingLanguage] = useState("fr");
  const all = useMemo(() => [...deck.sections.main, ...deck.sections.extra, ...deck.sections.side], [deck]);
  const cards = useCardNames(all);
  const [sections, setSections] = useState(["main", "extra", "side"]);
  const [copied, setCopied] = useState(false);
  const issues = new Set(deck.legality.issues.map((i) => i.name));
  const rows = (ids: number[]) => {
    const counts = new Map<number, number>();
    for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
    return [...counts].map(([id, n]) => ({ id, n, card: cards.get(id) }));
  };
  return (
    <aside className="browser-detail" aria-label={`Détail du deck ${deck.name}`} onMouseLeave={() => onHover(null)}>
      <header>
        <button className="icon-button browser-back" aria-label="Revenir aux résultats" onClick={onClose}>
          <ArrowLeft size={18} />
        </button>
        <div>
          <h3>{deck.name}</h3>
          <p>
            <span className={`source-badge inline ${deck.source}`}>{SOURCE_LABELS[deck.source]}</span>
            {deck.author && ` par ${deck.author}`} · publié {since(deck.created, deck.approximate)}
            {deck.updated && deck.updated !== deck.created ? ` · modifié ${since(deck.updated, deck.approximate)}` : ""}
          </p>
          {deck.event && (
            <p className="browser-event">
              <Trophy size={13} />
              {[deck.event.placement, deck.event.name].filter(Boolean).join(" · ")}
              {deck.event.players ? ` · ${deck.event.players} joueurs` : ""}
            </p>
          )}
          <LegalityBadge deck={deck} legality={legality} />
        </div>
      </header>
      {deck.legality.issues.length > 0 && (
        <p className="browser-issues" role="note">
          Au-dessus de la limite TCG : {deck.legality.issues.map((i) => `${i.name} (${i.copies} / ${i.limit})`).join(", ")}. Le deck reste importable : ajustez les quantités avant d’imprimer.
        </p>
      )}
      <div className="browser-actions">
        <div className="browser-sections" role="group" aria-label="Sections à importer">
          {(["main", "extra", "side"] as const).map((s) => (
            <label key={s} className="checkbox">
              <input type="checkbox" checked={sections.includes(s)} disabled={!deck.sections[s].length} onChange={(e) => setSections((all) => (e.target.checked ? [...all, s] : all.filter((x) => x !== s)))} />
              <span>
                {sectionTitle(s)} ({deck.sections[s].length})
              </span>
            </label>
          ))}
        </div>
        <label className="browser-language">
          <span>Cartes sans français officiel</span>
          <select aria-label="Cartes sans français officiel" value={missingLanguage} onChange={(e) => setMissingLanguage(e.target.value)}>
            <option value="fr">Français provisoire si disponible</option>
            <option value="en">Anglais original</option>
          </select>
        </label>
        <button className="button primary" disabled={!!busy || !sections.some((s) => deck.sections[s as "main"].length)} onClick={() => onImport(deck, sections, missingLanguage)}>
          {busy ? <LoaderCircle className="spin" size={16} /> : <Download size={16} />}
          Importer comme nouveau deck
        </button>
        <a className="button secondary" href={deck.url} target="_blank" rel="noreferrer">
          <ExternalLink size={16} />
          Voir sur {SOURCE_LABELS[deck.source]}
        </a>
        <button
          className="button secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(sectionsToYdke(deck.sections)).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
          }}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? "Lien copié" : "Copier le lien ydke://"}
        </button>
      </div>
      {(["main", "extra", "side"] as const).map((s) =>
        deck.sections[s].length ? (
          <section key={s} className="browser-list">
            <h4>
              {sectionTitle(s)} <small>{deck.sections[s].length} cartes</small>
            </h4>
            <ul>
              {rows(deck.sections[s]).map(({ id, n, card }) => (
                <li
                  key={id}
                  tabIndex={0}
                  className={card && issues.has(card.name) ? "over-limit" : ""}
                  onMouseEnter={() => card && onHover({ id, card: card.card })}
                  onFocus={() => card && onHover({ id, card: card.card })}
                  onBlur={() => onHover(null)}
                >
                  <img src={`/api/images/${id}`} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                  <span>
                    <strong>{n}×</strong> {card ? card.name : <em>Carte {id}</em>}
                    {card?.name_en && card.name_en !== card.name && <small>{card.name_en}</small>}
                  </span>
                  {card && issues.has(card.name) && <Ban size={14} aria-label="Au-dessus de la limite TCG" />}
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </aside>
  );
}

// Archetype filter: every archetype of the catalog, searchable in English or
// through French card names, with its number of cards.
type Archetype = { name: string; count: number; fr: string[] };
let archetypeList: Promise<Archetype[]> | null = null;
const loadArchetypes = () => (archetypeList ||= fetch("/api/archetypes/all").then((r) => (r.ok ? r.json() : [])).catch(() => ((archetypeList = null), [])));
const plain = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function ArchetypePicker({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState<Archetype[]>([]);
  const [text, setText] = useState("");
  const [viaFrench, setViaFrench] = useState<string[]>([]);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) loadArchetypes().then(setAll);
  }, [open]);
  // French card names beyond the samples: ask the server (same as the search bar).
  useEffect(() => {
    if (!open || text.trim().length < 3) return setViaFrench([]);
    const controller = new AbortController();
    fetch(`/api/archetypes?q=${encodeURIComponent(text)}`, { signal: controller.signal }).then((r) => r.json()).then((list) => setViaFrench(list.map((a: any) => a.name))).catch(() => {});
    return () => controller.abort();
  }, [text, open]);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !root.current?.contains(e.target as Node)) {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close, true);
    };
  }, [open]);
  const q = plain(text.trim());
  const shown = all.filter((a) => !q || plain(a.name).includes(q) || a.fr.some((n) => plain(n).includes(q)) || viaFrench.includes(a.name));
  return (
    <div className="archetype-picker" ref={root}>
      <button type="button" className={`archetype-toggle ${value ? "set" : ""}`} aria-haspopup="listbox" aria-expanded={open} aria-label={`Archétype : ${value || "tous"}`} onClick={() => setOpen(!open)}>
        <span>{value || "Tous les archétypes"}</span>
      </button>
      {open && (
        <div className="archetype-menu">
          <input autoFocus value={text} placeholder="Chercher un archétype (FR ou EN)…" aria-label="Chercher un archétype" onChange={(e) => setText(e.target.value)} />
          <ul role="listbox" aria-label="Archétypes">
            <li role="option" aria-selected={!value} onClick={() => { onChange(""); setOpen(false); }}>
              <strong>Tous les archétypes</strong>
            </li>
            {shown.slice(0, 300).map((a) => (
              <li key={a.name} role="option" aria-selected={value === a.name} onClick={() => { onChange(a.name); setOpen(false); setText(""); }}>
                <strong>{a.name}</strong>
                <small>{a.count} carte{a.count > 1 ? "s" : ""}{a.fr.length ? ` · ${a.fr.join(", ")}` : ""}</small>
              </li>
            ))}
            {!all.length && <li className="fine">Chargement…</li>}
            {all.length > 0 && !shown.length && <li className="fine">Aucun archétype trouvé.</li>}
          </ul>
          {shown.length > 300 && <p className="fine">Affinez la recherche pour voir les {shown.length - 300} autres.</p>}
        </div>
      )}
    </div>
  );
}

type Suggestion = { kind: "card" | "archetype" | "name" | "author"; label: string; detail?: string; id?: number };
function BrowserSearch({ query, setQuery }: { query: BrowserQuery; setQuery: (q: BrowserQuery) => void }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [found, setFound] = useState<Suggestion[]>([]);
  useEffect(() => {
    const value = text.trim();
    if (value.length < 2) return setFound([]);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const [cards, archetypes] = await Promise.all([
        fetch(`/api/cards/autocomplete?q=${encodeURIComponent(value)}`, { signal: controller.signal }).then((r) => r.json()).catch(() => ({ data: [] })),
        fetch(`/api/archetypes?q=${encodeURIComponent(value)}`, { signal: controller.signal }).then((r) => r.json()).catch(() => []),
      ]);
      if (controller.signal.aborted) return;
      setFound([
        ...archetypes.map((a: any) => ({ kind: "archetype" as const, label: a.name, detail: a.example ? `via « ${a.example} »` : "" })),
        ...cards.data.slice(0, 6).map((c: any) => ({ kind: "card" as const, label: c.name, detail: c.name_en !== c.name ? c.name_en : "", id: c.id })),
        { kind: "name" as const, label: value },
        { kind: "author" as const, label: value },
      ]);
      setIndex(0);
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);
  function choose(s: Suggestion) {
    if (s.kind === "card") {
      if (!query.cards.some((c) => c.id === s.id)) setQuery({ ...query, cards: [...query.cards, { id: s.id!, name: s.label }].slice(0, 6), exclude: query.exclude.filter((c) => c.id !== s.id) });
    } else setQuery({ ...query, [s.kind]: s.label });
    setText("");
    setOpen(false);
  }
  const kindLabel = { card: "Carte", archetype: "Archétype", name: "Nom du deck", author: "Auteur" };
  const chips = [
    ...(query.archetype ? [{ key: "archetype", label: `Archétype : ${query.archetype}`, remove: () => setQuery({ ...query, archetype: "" }) }] : []),
    ...(query.name ? [{ key: "name", label: `Nom : « ${query.name} »`, remove: () => setQuery({ ...query, name: "" }) }] : []),
    ...(query.author ? [{ key: "author", label: `Auteur : ${query.author}`, remove: () => setQuery({ ...query, author: "" }) }] : []),
  ];
  return (
    <div className="browser-search">
      <div className="searchbox" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(false)}>
        <Search size={18} />
        <input
          value={text}
          role="combobox"
          aria-expanded={open && found.length > 0}
          aria-controls="browser-suggestions"
          aria-label="Rechercher des decks par carte, archétype, nom ou auteur"
          placeholder="Carte, archétype, nom de deck ou auteur… (FR ou EN)"
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setIndex((i) => (found.length ? (i + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length : 0));
            } else if (e.key === "Enter" && found[index]) {
              e.preventDefault();
              choose(found[index]);
            } else if (e.key === "Escape") setOpen(false);
          }}
        />
        {open && found.length > 0 && (
          <ul id="browser-suggestions" role="listbox" className="browser-suggestions">
            {found.map((s, i) => (
              <li key={s.kind + s.label + i} role="option" aria-selected={i === index} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setIndex(i)} onClick={() => choose(s)}>
                <span className={`suggestion-kind ${s.kind}`}>{kindLabel[s.kind]}</span>
                <span>{s.label}</span>
                {s.detail && <small>{s.detail}</small>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {(chips.length > 0 || query.cards.length > 0 || query.exclude.length > 0) && (
        <div className="browser-chips">
          {chips.map((c) => (
            <span key={c.key} className="chip">
              {c.label}
              <button aria-label={`Retirer le filtre ${c.label}`} onClick={c.remove}>
                <X size={12} />
              </button>
            </span>
          ))}
          {query.cards.map((c) => (
            <span key={c.id} className="chip card">
              Contient : {c.name}
              <button className="chip-action" title="Rechercher les decks qui ne contiennent pas cette carte" onClick={() => setQuery({ ...query, cards: query.cards.filter((x) => x.id !== c.id), exclude: [...query.exclude, c] })}>
                exclure
              </button>
              <button aria-label={`Retirer la carte ${c.name}`} onClick={() => setQuery({ ...query, cards: query.cards.filter((x) => x.id !== c.id) })}>
                <X size={12} />
              </button>
            </span>
          ))}
          {query.exclude.map((c) => (
            <span key={c.id} className="chip exclude">
              Sans : {c.name}
              <button aria-label={`Retirer l’exclusion de ${c.name}`} onClick={() => setQuery({ ...query, exclude: query.exclude.filter((x) => x.id !== c.id) })}>
                <X size={12} />
              </button>
            </span>
          ))}
          <button className="text-button" onClick={() => setQuery({ ...query, name: "", archetype: "", author: "", cards: [], exclude: [] })}>
            Tout effacer
          </button>
        </div>
      )}
    </div>
  );
}

export function DeckBrowser({ hasNextList, busy, error, onImport, onClose }: { hasNextList: boolean; busy: string; error: string; onImport: (deck: FoundDeck, sections: string[], missingLanguage: string) => void; onClose: () => void }) {
  const [stored, setQuery] = useStoredState<BrowserQuery>("atelier.deckBrowser", DEFAULT_QUERY);
  const query = { ...stored, legality: stored.legality === "next" && !hasNextList ? "any" : stored.legality };
  const browser = useDeckBrowser(query);
  const [selected, setSelected] = useState<FoundDeck | null>(null);
  // Hovered card of the open deck: shown large in place of the results.
  const [hovered, setHovered] = useState<Hovered>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>();
  const hover = (card: Hovered) => {
    clearTimeout(hideTimer.current);
    if (card) setHovered(card);
    else hideTimer.current = setTimeout(() => setHovered(null), 150);
  };
  useEffect(() => setHovered(null), [selected?.key]);
  const sentinel = useRef<HTMLDivElement>(null);
  const available = sourcesFor(query.category);
  const set = (patch: Partial<BrowserQuery>) => setQuery({ ...query, ...patch });
  // Keep loading while the end of the list is visible (pages may be filtered).
  useEffect(() => {
    const node = sentinel.current;
    if (!node) return;
    const observer = new IntersectionObserver((items) => items.some((i) => i.isIntersecting) && browser.loadMore(), { rootMargin: "400px" });
    observer.observe(node);
    return () => observer.disconnect();
  });
  const notices = Object.entries(browser.states).flatMap(([source, s]) => [
    ...(s.notice ? [`${SOURCE_LABELS[source]} : ${s.notice.replace(/^Master Duel Meta : /, "")}`] : []),
  ]);
  const errors = Object.entries(browser.states).filter(([, s]) => s.error);
  const hidden = Object.values(browser.states).reduce((n, s) => n + s.hidden, 0);
  return (
    <Dialog title="Explorer les decks" full onClose={onClose}>
      <div className={`deck-browser ${selected ? "has-detail" : ""}`}>
        {selected && hovered && (
          <div className="browser-hover" aria-live="polite">
            <CardPreview card={hovered.card} artId={hovered.id} />
          </div>
        )}
        <div className={`browser-main ${selected && hovered ? "covered" : ""}`}>
          <BrowserSearch query={query} setQuery={setQuery} />
          <div className="browser-filters">
            <div className="filter-field">
              <span>Archétype</span>
              <ArchetypePicker value={query.archetype} onChange={(archetype) => set({ archetype })} />
            </div>
            <label>
              <span>Type de deck</span>
              <select aria-label="Type de deck" value={query.category} onChange={(e) => set({ category: e.target.value })}>
                {CATEGORY_LABELS.map(([v, l]) => (<option key={v} value={v}>{l}</option>))}
              </select>
            </label>
            <label>
              <span>
                Banlist{" "}
                <OptionHelp name="Filtre banlist">
                  Ne garde que les decks dont aucune carte ne dépasse sa limite TCG Advanced (Main, Extra et Side cumulés). « Prochaine liste » utilise la liste officielle à venir ou vos changements annoncés. Les decks Master Duel suivent une autre liste et sont alors exclus.
                </OptionHelp>
              </span>
              <select aria-label="Filtre banlist" value={query.legality} onChange={(e) => set({ legality: e.target.value })}>
                <option value="any">Indifférente</option>
                <option value="current">Conforme à la liste en vigueur</option>
                {hasNextList && <option value="next">Conforme à la prochaine liste</option>}
              </select>
            </label>
            <label>
              <span>Période</span>
              <select aria-label="Période" value={query.period} onChange={(e) => set({ period: e.target.value })}>
                {PERIOD_LABELS.map(([v, l]) => (<option key={v} value={v}>{l}</option>))}
              </select>
            </label>
            <label>
              <span>Trier par</span>
              <select aria-label="Trier les decks par" value={query.sort} onChange={(e) => set({ sort: e.target.value })}>
                {SORT_LABELS.map(([v, l]) => (<option key={v} value={v}>{l}</option>))}
              </select>
            </label>
            <fieldset className="browser-sources">
              <legend>Sources</legend>
              {Object.entries(SOURCE_LABELS).map(([source, label]) => (
                <label key={source} className="checkbox" title={available.includes(source) ? undefined : "Cette source ne propose pas ce type de deck"}>
                  <input
                    type="checkbox"
                    checked={query.sources.includes(source) && available.includes(source)}
                    disabled={!available.includes(source)}
                    onChange={(e) => set({ sources: e.target.checked ? [...query.sources, source] : query.sources.filter((s) => s !== source) })}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>
          </div>
          <p className="browser-status" role="status">
            {browser.loading && !browser.decks.length ? (
              <><LoaderCircle className="spin" size={14} /> Recherche dans {browser.active.map((s) => SOURCE_LABELS[s]).join(" et ")}…</>
            ) : (
              <>
                {browser.decks.length} deck{browser.decks.length > 1 ? "s" : ""} affiché{browser.decks.length > 1 ? "s" : ""}
                {browser.buffered > 0 && ` · ${browser.buffered} autre${browser.buffered > 1 ? "s" : ""} déjà chargé${browser.buffered > 1 ? "s" : ""}, affiché${browser.buffered > 1 ? "s" : ""} à leur place chronologique en continuant`}
                {" · Chargés : "}
                {browser.active.map((s) => `${SOURCE_LABELS[s]} ${browser.states[s]?.decks.length ?? 0}`).join(", ")}
                {hidden > 0 && ` · ${hidden} écarté${hidden > 1 ? "s" : ""} (critères ou banlist non respectés)`}
              </>
            )}
          </p>
          {notices.map((n) => (<p key={n} className="fine browser-notice">{n}</p>))}
          {errors.map(([source, s]) => (
            <p key={source} className="notice error browser-notice">
              {SOURCE_LABELS[source]} indisponible : {s.error}
              <button className="text-button" onClick={() => browser.retry(source)}>Réessayer</button>
            </p>
          ))}
          {!browser.active.length && <p className="fine">Cochez au moins une source.</p>}
          <div className="browser-grid">
            {browser.decks.map((deck) => (
              <DeckTile key={deck.key} deck={deck} legality={query.legality} selected={selected?.key === deck.key} onOpen={() => setSelected(deck)} />
            ))}
          </div>
          {!browser.loading && !browser.decks.length && browser.active.length > 0 && !errors.length && (
            <div className="search-feedback">
              <Compass size={26} />
              <h3>Aucun deck trouvé</h3>
              <p>Essayez un archétype, retirez un filtre ou élargissez la période. Les noms de cartes français et anglais sont reconnus.</p>
            </div>
          )}
          {(browser.hasMore || browser.buffered > 0) && (
            <div ref={sentinel} className="load-more">
              <button className="text-button" disabled={browser.loading} onClick={browser.loadMore}>
                {browser.loading ? <LoaderCircle className="spin" size={14} /> : null}
                {browser.loading ? "Chargement…" : "Afficher plus de decks"}
              </button>
            </div>
          )}
        </div>
        {selected && error && <p className="notice error browser-import-error" role="alert">{error}</p>}
        {selected && <DeckDetail key={selected.key} deck={selected} legality={query.legality} busy={busy} onImport={onImport} onClose={() => setSelected(null)} onHover={hover} />}
      </div>
    </Dialog>
  );
}
