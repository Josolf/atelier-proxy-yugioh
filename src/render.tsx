import React, { useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { RenderCardContext } from "./renderer-store";
import { chooseArtwork } from './artwork';
import { cardFields, defaultCrop, CARD_BACK_URL } from "./domain.mjs";
import { getEmptyCard } from "../lib/ygocarder/model/card";
import { getArtCanvasCoordinate } from "../lib/ygocarder/model/canvas";
import { useMasterSeriDrawer } from "../lib/ygocarder/service/use-master-seri/use-master-seri";

export type CardData = {
  id: number;
  name: string;
  frameType: string;
  type: string;
  desc: string;
  race: string;
  card_images: { id: number }[];
  [key: string]: any;
};
export type Entry = {
  disabled?: boolean;
  key: string;
  card: CardData;
  quantity: number;
  artId: number;
  customArt?: string;
  artSource?: 'auto' | 'original';
  section?: 'main' | 'extra' | 'side';
  crop?: { zoom: number; x: number; y: number };
};
export type Rendered = {
  url: string;
  bytes: Uint8Array;
  width: number;
  height: number;
  artWidth: number;
  artHeight: number;
  artSource?: string;
  artNote?: string;
};
const canvasNames = [
  "artwork",
  "attribute",
  "background",
  "cardIcon",
  "creator",
  "effect",
  "export",
  "finish",
  "frame",
  "iconImage",
  "name",
  "overlay",
  "password",
  "pendulumEffect",
  "pendulumScale",
  "preview",
  "setId",
  "stat",
  "sticker",
  "type",
];
let fontsPromise: Promise<any> | undefined;
function loadFonts() {
  return (fontsPromise ||= Promise.all(
    Array.from(document.fonts).map((font) => font.load()),
  ).catch((e) => {
    fontsPromise = undefined;
    throw new Error(
      "Impossible de charger les polices de cartes. Rechargez la page.",
    );
  }));
}
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = setTimeout(() => {
      img.src = "";
      reject(new Error("Le chargement de l’illustration a expiré. Réessayez."));
    }, 45000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      reject(
        new Error(
          "Illustration inaccessible. Vérifiez la connexion, puis réessayez.",
        ),
      );
    };
    img.src = src;
  });
}
function Drawer({ card, art, entry, dpi, done, fail, canvases }: any) {
  const globalScale = (59 * dpi) / 25.4 / 813;
  const canvasMap = useMemo(() => {
    const map: any = { lightboxRef: { current: null } };
    for (const name of canvasNames) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(813 * globalScale);
      canvas.height = Math.round(1185 * globalScale);
      canvases.push(canvas);
      map[`${name}CanvasRef`] = { current: canvas };
    }
    const ratio = getArtCanvasCoordinate(
      card.isPendulum,
      card.opacity,
      undefined,
      card.pendulumSize,
    ).ratio;
    const canvas = map.artworkCanvasRef.current;
    canvas.width = Math.max(art.naturalWidth, 800);
    canvas.height = Math.round(canvas.width / ratio);
    const crop = entry.crop || defaultCrop(entry);
    let sw = art.naturalWidth,
      sh = sw / ratio;
    if (sh > art.naturalHeight) {
      sh = art.naturalHeight;
      sw = sh * ratio;
    }
    sw /= crop.zoom;
    sh /= crop.zoom;
    canvas
      .getContext("2d")
      .drawImage(
        art,
        ((art.naturalWidth - sw) * crop.x) / 100,
        ((art.naturalHeight - sh) * crop.y) / 100,
        sw,
        sh,
        0,
        0,
        canvas.width,
        canvas.height,
      );
    return map;
  }, []);
  const { onExport } = useMasterSeriDrawer(true, canvasMap, {
    imageChangeCount: 1,
    isInitializing: false,
    language: {
      "error.draw.error.message": "Rendu impossible",
      "error.draw.error.description": "Une ressource de carte manque.",
    },
    globalScale,
  });
  useEffect(() => {
    let active = true;
    (async () => {
      await onExport({
        isPendulum: card.isPendulum,
        opacity: card.opacity,
        pendulumSize: card.pendulumSize,
        onError: fail,
        onSuccess: () => {},
        isRelevant: () => active,
      });
      if (active) done(canvasMap.exportCanvasRef.current);
    })().catch(fail);
    return () => {
      active = false;
    };
  }, []);
  return null;
}
const cache = new Map<string, Rendered>();
let backPromise: Promise<Rendered> | undefined;
export function loadCardBack(): Promise<Rendered> {
  return (backPromise ||= (async () => {
    const response = await fetch(CARD_BACK_URL);
    if (!response.ok)
      throw new Error("Le fichier du dos de carte est inaccessible.");
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    try {
      const img = await loadImage(url);
      return {
        url,
        bytes: new Uint8Array(await blob.arrayBuffer()),
        width: img.naturalWidth,
        height: img.naturalHeight,
        artWidth: img.naturalWidth,
        artHeight: img.naturalHeight,
      };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  })().catch((error) => {
    backPromise = undefined;
    throw error;
  }));
}
// An evicted render can still be displayed or used by an export. Release its
// blob only after all consumers have released the Rendered object.
const blobCleanup = new FinalizationRegistry<string>((url) =>
  URL.revokeObjectURL(url),
);
const pending = new Map<string, Promise<Rendered>>();
let queue: Promise<any> = Promise.resolve();
// `mark` replaces the automatic PROXY-FR / PROXY-EN edition mark when set.
export function renderKey(entry: Entry, dpi = 350, mark = "") {
  return JSON.stringify([
    entry.card,
    entry.artId,
    entry.customArt || "",
    entry.crop,
    entry.artSource || 'auto',
    dpi,
    mark,
  ]);
}
export function renderCard(entry: Entry, dpi = 350, mark = ""): Promise<Rendered> {
  const key = renderKey(entry, dpi, mark);
  if (cache.has(key)) return Promise.resolve(cache.get(key)!);
  if (pending.has(key)) return pending.get(key)!;
  const job = queue.then(async () => {
    await loadFonts();
    const fields = cardFields(entry.card);
    const card = { ...getEmptyCard(), ...fields, setId: mark || fields.setId };
    const selected = entry.customArt
      ? {image:await loadImage(entry.customArt),source:'Image personnelle',note:'Illustration importée conservée.'}
      : await chooseArtwork(entry,loadImage);
    const art = selected.image;
    const host = document.createElement("div");
    const root = createRoot(host);
    const canvases: HTMLCanvasElement[] = [];
    try {
      const canvas = await new Promise<HTMLCanvasElement>((done, fail) => {
        root.render(
          <RenderCardContext.Provider value={card}>
            <Drawer
              card={card}
              art={art}
              entry={entry}
              dpi={dpi}
              done={done}
              fail={fail}
              canvases={canvases}
            />
          </RenderCardContext.Provider>,
        );
      });
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) =>
            b
              ? resolve(b)
              : reject(new Error("Impossible de créer l’image de la carte.")),
          "image/png",
        ),
      );
      const result = {
        url: URL.createObjectURL(blob),
        bytes: new Uint8Array(await blob.arrayBuffer()),
        width: canvas.width,
        height: canvas.height,
        artWidth: art.naturalWidth,
        artHeight: art.naturalHeight,
        artSource: selected.source,
        artNote: selected.note,
      };
      cache.set(key, result);
      blobCleanup.register(result, result.url);
      // Large professional renders must not accumulate hundreds of PNGs.
      let cacheBytes = Array.from(cache.values()).reduce(
        (n, img) => n + img.bytes.length,
        0,
      );
      while (
        cache.size > 1 &&
        (cache.size > 220 || cacheBytes > 96 * 1024 * 1024)
      ) {
        const oldest = cache.keys().next().value!;
        cacheBytes -= cache.get(oldest)!.bytes.length;
        cache.delete(oldest);
      }
      return result;
    } finally {
      root.unmount();
      // Free backing stores immediately between serial 1200 ppp renders.
      for (const canvas of canvases) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  });
  queue = job.catch(() => {});
  pending.set(key, job);
  job.then(
    () => pending.delete(key),
    () => pending.delete(key),
  );
  return job;
}
