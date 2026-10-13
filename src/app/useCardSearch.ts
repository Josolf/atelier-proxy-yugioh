import { useEffect, useRef, useState } from "react";
import type { CardData } from "../render";
import type { CatalogStatus } from "./types";
import { api, searchable } from "./api";

export type SearchFilters = { category?: string; attribute?: string; level?: string };
export const PAGE_SIZE = 40;
export const hasActiveFilters = (f: SearchFilters) => !!(f.category || f.attribute || f.level);

// Catalog search with filters. Results accumulate page after page while the
// list scrolls; a new query or filter starts again from the first page.
export function useCardSearch(onCatalog: (status: CatalogStatus) => void) {
  const [q, setQ] = useState("");
  const [filters, setFiltersState] = useState<SearchFilters>({});
  const [results, setResults] = useState<CardData[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [approximate, setApproximate] = useState(false);
  const [revision, setRevision] = useState(0);
  const catalog = useRef(onCatalog);
  catalog.current = onCatalog;
  const active = searchable(q) || (!q.trim() && hasActiveFilters(filters));
  useEffect(() => {
    if (!active) {
      setResults([]);
      setTotal(0);
      setBusy(false);
      setError("");
      setWarning("");
      return;
    }
    const controller = new AbortController();
    setBusy(true);
    setError("");
    if (!offset) setWarning("");
    const params = new URLSearchParams({ q, offset: String(offset) });
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    const timer = setTimeout(
      () =>
        api(params.toString(), controller.signal).then(
          (r) => {
            setResults((previous) => (offset ? [...previous, ...r.data] : r.data));
            setApproximate(!!r.approximate);
            setTotal(r.total);
            if (r.catalog) catalog.current(r.catalog);
            if (r.warning) setWarning(r.warning);
            setBusy(false);
          },
          (e) => {
            if (e.name !== "AbortError") {
              setError(e.message);
              if (!offset) setResults([]);
              setBusy(false);
            }
          },
        ),
      offset ? 0 : 300,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, filters, offset, revision, active]);
  return {
    q,
    filters,
    results,
    total,
    busy: busy && !offset,
    loadingMore: busy && offset > 0,
    error,
    warning,
    setWarning,
    approximate,
    active,
    revision,
    search(value: string) {
      setQ(value);
      setOffset(0);
    },
    setFilters(next: SearchFilters) {
      setFiltersState(next);
      setOffset(0);
    },
    loadMore() {
      if (!busy && results.length < total) setOffset(results.length);
    },
    retry: () => setRevision((r) => r + 1),
    refresh() {
      setOffset(0);
      setRevision((r) => r + 1);
    },
  };
}
export type CardSearch = ReturnType<typeof useCardSearch>;
