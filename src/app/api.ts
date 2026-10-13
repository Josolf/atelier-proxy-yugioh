import { cardFields, expandDeck, normalizePrintSettings } from "../domain.mjs";
import { SECTIONS } from "../deck-transfer.mjs";
import { chooseLanguage } from "../card-language.mjs";
import type { CardData, Entry } from "../render";
import type { CatalogStatus, Settings } from "./types";

export const defaults = normalizePrintSettings() as Settings;
export const searchable = (value: string) =>
  value.trim().length >= 2 || /^\d$/.test(value.trim());
export async function api(query: string, signal?: AbortSignal) {
  const response = await fetch(`/api/cards?${query}`, { signal });
  const body = await response.json();
  if (!response.ok)
    throw new Error(body.error || "La recherche a échoué. Réessayez.");
  return body as {
    data: CardData[];
    total: number;
    catalog?: CatalogStatus;
    warning?: string;
    approximate?: boolean;
  };
}
// JSON POST helper for the local API; throws the server's French message.
export async function post(url: string, data: unknown = {}) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await response.json();
  if (!response.ok) throw Error(body.error || "Le service est indisponible.");
  return body;
}
export function fileName(name: string) {
  return (
    name
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
      .slice(0, 80) || "mon-deck"
  );
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function validateWorkspace(value: any) {
  if (!value || !Array.isArray(value.entries) || value.entries.length > 180)
    throw new Error("Ce fichier n’est pas une sauvegarde de deck valide.");
  const entries: Entry[] = value.entries.map((e: any) => {
    if (!e || (e.section != null && !SECTIONS.includes(e.section)))
      throw new Error("Section de carte invalide.");
    if (
      !e.card ||
      typeof e.card.name !== "string" ||
      typeof e.card.desc !== "string" ||
      !Number.isSafeInteger(e.card.id) ||
      !Array.isArray(e.card.card_images) ||
      !e.card.card_images.length
    )
      throw new Error("Une carte du fichier est invalide.");
    cardFields(e.card);
    if (!e.card.card_images.some((i: any) => i.id === e.artId))
      throw new Error("Une illustration du fichier est invalide.");
    if (
      e.customArt &&
      (typeof e.customArt !== "string" ||
        !/^data:image\/(png|jpeg|webp);base64,/.test(e.customArt) ||
        e.customArt.length > 14000000)
    )
      throw new Error("Image personnelle invalide ou trop volumineuse.");
    if (
      e.crop &&
      (!Number.isFinite(e.crop.zoom) ||
        e.crop.zoom < 1 ||
        e.crop.zoom > 3 ||
        !Number.isFinite(e.crop.x) ||
        e.crop.x < 0 ||
        e.crop.x > 100 ||
        !Number.isFinite(e.crop.y) ||
        e.crop.y < 0 ||
        e.crop.y > 100)
    )
      throw new Error("Recadrage invalide.");
    return {
      ...e,
      key: typeof e.key === "string" ? e.key : crypto.randomUUID(),
    };
  });
  expandDeck(entries);
  const s = value.settings || defaults;
  return {
    entries,
    name:
      typeof value.name === "string"
        ? value.name.slice(0, 80)
        : "Mon deck de test",
    settings: normalizePrintSettings(s) as Settings,
  };
}

// Cards without French text are added in their original English, explicitly.
export const addable = (card: CardData) => (card.translationError ? chooseLanguage(card, "en") : card);
