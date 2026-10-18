import { useEffect, useMemo, useRef, useState } from "react";
import type { CardData } from "../render";
import { api } from "./api";

export type Announced = { konamiId: number; status: number; name: string };
type Preferences = { favorites: number[]; recent: number[]; anticipated: Announced[] };

async function save(patch: Partial<Preferences>) {
  const response = await fetch("/api/preferences", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!response.ok) throw Error("Préférences non enregistrées.");
}

// Favourite cards (star) and recently added cards, shown in the search panel
// when no search is active. Cards are resolved from the catalog by ID.
export function usePreferences(onError: (message: string) => void) {
  const [prefs, setPrefs] = useState<Preferences>({ favorites: [], recent: [], anticipated: [] });
  const cards = useRef(new Map<number, CardData>());
  const [, setResolved] = useState(0);
  useEffect(() => {
    fetch("/api/preferences")
      .then((r) => (r.ok ? r.json() : null))
      .then((value) => value && setPrefs({ anticipated: [], ...value }))
      .catch(() => {});
  }, []);
  const ids = useMemo(() => [...new Set([...prefs.favorites, ...prefs.recent])], [prefs]);
  useEffect(() => {
    const missing = ids.filter((id) => !cards.current.has(id));
    if (!missing.length) return;
    api(`ids=${missing.slice(0, 200).join(",")}`)
      .then((r) => {
        for (const card of r.data) cards.current.set(card.id, card);
        setResolved((n) => n + 1);
      })
      .catch(() => {});
  }, [ids]);
  function update(next: Preferences, patch: Partial<Preferences>) {
    setPrefs(next);
    save(patch).catch((e) => onError(e.message));
  }
  const list = (values: number[]) => values.map((id) => cards.current.get(id)).filter(Boolean) as CardData[];
  return {
    favoriteIds: new Set(prefs.favorites),
    favoriteCards: list(prefs.favorites),
    recentCards: list(prefs.recent.filter((id) => !prefs.favorites.includes(id))).slice(0, 12),
    toggleFavorite(card: CardData) {
      cards.current.set(card.id, card);
      const favorites = prefs.favorites.includes(card.id)
        ? prefs.favorites.filter((id) => id !== card.id)
        : [card.id, ...prefs.favorites];
      update({ ...prefs, favorites }, { favorites });
    },
    anticipated: prefs.anticipated,
    setAnticipated(anticipated: Announced[]) {
      update({ ...prefs, anticipated }, { anticipated });
    },
    noteAdded(card: CardData) {
      cards.current.set(card.id, card);
      const recent = [card.id, ...prefs.recent.filter((id) => id !== card.id)].slice(0, 24);
      if (recent.join() !== prefs.recent.join()) update({ ...prefs, recent }, { recent });
    },
  };
}
