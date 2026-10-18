import { useEffect, useMemo, useRef, useState } from "react";

export type BrowserQuery = {
  name: string;
  archetype: string;
  author: string;
  cards: { id: number; name: string }[];
  exclude: { id: number; name: string }[];
  category: string;
  sort: string;
  period: string;
  legality: string;
  sources: string[];
};
export type FoundDeck = {
  key: string;
  source: "ygoprodeck" | "mdm";
  name: string;
  author: string;
  category: string;
  created: string | null;
  updated: string | null;
  approximate: boolean;
  views: number | null;
  event: { name: string; placement: string; players: number | null } | null;
  url: string;
  cover: number | null;
  sections: { main: number[]; extra: number[]; side: number[] };
  counts: { main: number; extra: number; side: number };
  legality: { status: string; issues: { name: string; copies: number; limit: number }[] };
};
type SourceState = { decks: FoundDeck[]; next: number | null; loading: boolean; error: string; notice: string; hidden: number };
// Which sources can answer a deck category (Master Duel Meta only lists Master Duel decks).
export const CATEGORY_SOURCES: Record<string, string[]> = {
  all: ["ygoprodeck", "mdm"],
  tournaments: ["ygoprodeck", "mdm"],
  master_duel: ["ygoprodeck", "mdm"],
};
export const sourcesFor = (category: string) => CATEGORY_SOURCES[category] || ["ygoprodeck"];

const time = (iso: string | null) => (iso ? Date.parse(iso) : 0);
export function sortKey(deck: FoundDeck, sort: string) {
  if (sort === "views") return deck.views ?? -1;
  if (sort === "updated") return time(deck.updated) || time(deck.created);
  return time(deck.created);
}

// Pages from each source are merged in one order. A deck is shown only once no
// unloaded deck of another source can come before it (k-way merge watermark).
export function mergeSources(states: Record<string, SourceState>, sort: string) {
  const ascending = sort === "old";
  const open = Object.values(states).filter((s) => s.next != null && s.decks.length);
  const frontier = open.length
    ? (ascending ? Math.min : Math.max)(...open.map((s) => sortKey(s.decks[s.decks.length - 1], sort)))
    : null;
  const all = Object.values(states).flatMap((s) => s.decks);
  const seen = new Set<string>();
  const unique = all.filter((d) => !seen.has(d.key) && seen.add(d.key));
  unique.sort((a, b) => (ascending ? sortKey(a, sort) - sortKey(b, sort) : sortKey(b, sort) - sortKey(a, sort)));
  const visible = frontier == null ? unique : unique.filter((d) => (ascending ? sortKey(d, sort) <= frontier : sortKey(d, sort) >= frontier));
  return { visible, buffered: unique.length - visible.length };
}

function params(q: BrowserQuery) {
  return new URLSearchParams({
    name: q.name,
    archetype: q.archetype,
    author: q.author,
    cards: q.cards.map((c) => c.id).join(","),
    exclude: q.exclude.map((c) => c.id).join(","),
    category: q.category,
    sort: q.sort,
    period: q.period,
    legality: q.legality,
  });
}
const empty = (): SourceState => ({ decks: [], next: 0, loading: false, error: "", notice: "", hidden: 0 });

export function useDeckBrowser(query: BrowserQuery) {
  const active = useMemo(() => sourcesFor(query.category).filter((s) => query.sources.includes(s)), [query.category, query.sources]);
  const signature = JSON.stringify([query, active]);
  const [states, setStates] = useState<Record<string, SourceState>>({});
  const generation = useRef(0);
  async function load(source: string, cursor: number, gen: number) {
    setStates((all) => ({ ...all, [source]: { ...(all[source] || empty()), loading: true, error: "" } }));
    try {
      const response = await fetch(`/api/deck-search?source=${source}&cursor=${cursor}&${params(query)}`);
      const value = await response.json();
      if (!response.ok) throw Error(value.error || "Source indisponible.");
      if (gen !== generation.current) return;
      setStates((all) => {
        const previous = all[source] || empty();
        return { ...all, [source]: { decks: [...previous.decks, ...value.decks], next: value.next, loading: false, error: "", notice: value.notice || previous.notice, hidden: previous.hidden + (value.hidden || 0) } };
      });
    } catch (e: any) {
      if (gen !== generation.current) return;
      setStates((all) => ({ ...all, [source]: { ...(all[source] || empty()), loading: false, error: e.message } }));
    }
  }
  // Debounced restart whenever the query changes.
  useEffect(() => {
    const gen = ++generation.current;
    setStates(Object.fromEntries(active.map((s) => [s, { ...empty(), loading: true }])));
    const timer = setTimeout(() => active.forEach((s) => load(s, 0, gen)), 350);
    return () => clearTimeout(timer);
  }, [signature]);
  const { visible, buffered } = mergeSources(states, query.sort);
  const loading = Object.values(states).some((s) => s.loading);
  const hasMore = Object.values(states).some((s) => s.next != null && !s.error);
  return {
    decks: visible,
    buffered,
    loading,
    hasMore,
    states,
    active,
    // Load the source that limits the merge (the one whose last deck is the frontier).
    loadMore() {
      if (loading) return;
      const ascending = query.sort === "old";
      const open = active.filter((s) => states[s]?.next != null && !states[s]?.error);
      if (!open.length) return;
      const edge = (s: string) => {
        const list = states[s].decks;
        return list.length ? sortKey(list[list.length - 1], query.sort) : ascending ? -Infinity : Infinity;
      };
      const target = open.reduce((a, b) => (ascending ? (edge(b) < edge(a) ? b : a) : edge(b) > edge(a) ? b : a));
      load(target, states[target].next!, generation.current);
    },
    retry(source: string) {
      load(source, states[source]?.next ?? 0, generation.current);
    },
  };
}
