import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { X, Download, Layers3, LayoutGrid, Check, LoaderCircle, Trash2, FolderOpen, CircleHelp, RotateCcw, Power, BarChart3, FileText, Compass, Gamepad2, Smartphone } from "lucide-react";
import JSZip from "jszip";
import { normalize, parseSheetRange, parseDeckText, printPages, CARD_BACK_KEY, expandDeck, MAX_DECK_SIZE, cardFields, layout, CARD_CORNER_RADIUS_MM } from "./domain.mjs";
import { cutSvg, cutDxf, cricutFileName, machineGuide } from "./cut-files.mjs";
import { renderCard, renderKey, loadCardBack, type Entry, type CardData, type Rendered } from "./render";
import { createPdf } from "./pdf.mjs";
import { createCalibrationPdf } from "./calibration.mjs";
import { createCombinedPdf } from "./multi-deck.mjs";
import { packDecks, unpackDecks, parseYdk, sectionOf, SECTIONS } from './deck-transfer.mjs';

import { moveEntry, sectionTitle, entriesForSection } from './deck-sections.mjs';
import { deckRestrictions, projectedBanlist, banlistChanges } from './deck-restrictions.mjs';
import { selectedEntries, printableEntries } from './export-selection.mjs';
import { loadWorkspace, saveWorkspace, listDecks, createDeck, loadDeck, renameDeck, deleteDeck, importDecks } from "./storage";
import type { Settings, Picture, CatalogStatus } from "./app/types";
import { api, post, defaults, download, fileName, validateWorkspace } from "./app/api";

import { ArtEditor } from "./app/dialogs/ArtEditor";
import { useCardSearch } from "./app/useCardSearch";
import { usePreferences } from "./app/usePreferences";
import { useStoredState } from "./app/useStoredState";
import { RecentDecksMenu } from "./app/RecentDecksMenu";
import { ThemeToggle } from "./app/ThemeToggle";
import { CardDetailsDialog } from "./app/dialogs/CardDetailsDialog";
import { HelpDialog } from "./app/dialogs/HelpDialog";
import { QuitDialog } from "./app/dialogs/QuitDialog";
import { ExportListDialog } from "./app/dialogs/ExportListDialog";
import { CompareDialog } from "./app/dialogs/CompareDialog";
import { ClearDialog } from "./app/dialogs/ClearDialog";
import { ExportSelectionDialog } from "./app/dialogs/ExportSelectionDialog";
import { LibraryDialog } from "./app/dialogs/LibraryDialog";
import { TransferDialog } from "./app/dialogs/TransferDialog";
import { ImportListDialog } from "./app/dialogs/ImportListDialog";
import { SearchPanel } from "./app/panels/SearchPanel";
import { DeckSections } from "./app/panels/DeckSections";
import { SheetPreview } from "./app/panels/SheetPreview";
import { PrintPanel } from "./app/panels/PrintPanel";
import { DeckWelcome } from "./app/panels/DeckWelcome";
import { StatsView } from "./app/panels/StatsView";
import { BanlistPanel } from "./app/panels/BanlistPanel";
import { AnnouncedDialog } from "./app/dialogs/AnnouncedDialog";
import { DeckBrowser } from "./app/browser/DeckBrowser";
import { DeckTest } from "./app/test/DeckTest";
import { CutDialog } from "./app/dialogs/CutDialog";
import { LanDialog } from "./app/dialogs/LanDialog";
import { TableApp } from "./app/table/TableApp";
import type { FoundDeck } from "./app/useDeckBrowser";
import "./style.css";

const sampleIds = [
  14558127, 89631139, 83764719, 44095762, 16178681, 84013237, 44508094,
  23995346, 38342335,
];
function App() {
  const [deckId, setDeckId] = useState("");
  const [libraryDecks, setLibraryDecks] = useState<any[]>([]);
  const [exportDeckIds, setExportDeckIds] = useState<string[]>([]);
  const [exportSelections,setExportSelections]=useState<Record<string,Record<string,number>|null>>({});
  const [selectionEditor,setSelectionEditor]=useState<any>(null);
  async function editExportSelection(id=deckId) {
    if(busy||!id)return;
    setBusy('Chargement de la sélection…');
    try {
      const data=id===deckId?{name,entries}:await readExportDeck(id);
      setSelectionEditor({id,...data,quantities:exportSelections[id]??Object.fromEntries(data.entries.map((e:Entry)=>[e.key,e.quantity]))});
    }catch(e:any){setError(e.message);setLibraryError(e.message);}finally{setBusy('');}
  }
  async function readExportDeck(id:string) {
    if(id===deckId)return {name,entries,settings};
    const response=await fetch(`/api/decks/${encodeURIComponent(id)}`);
    const value=await response.json();if(!response.ok)throw Error(value.error||'Deck indisponible.');
    return validateWorkspace(value);
  }
  function selectForExport(data:any,id:string) {return {...data,entries:selectedEntries(data.entries,exportSelections[id])};}
  const [newDeckName, setNewDeckName] = useState("Nouveau deck");
  const [deckAction, setDeckAction] = useState<{
    id: string;
    kind: "rename" | "delete";
  } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [libraryError, setLibraryError] = useState("");
  const [transferUrl,setTransferUrl]=useState('');
  const [transferError,setTransferError]=useState('');
  const [incomingDecks,setIncomingDecks]=useState<any[]>([]);
  const [incomingRemote,setIncomingRemote]=useState<any>(null);
  const [missingLanguage,setMissingLanguage]=useState('fr');
  const [includedSections,setIncludedSections]=useState<string[]>(['main','extra','side']);
  const [printUrl, setPrintUrl] = useState("");
  const [comparison, setComparison] = useState<[any, any] | null>(null);
  async function compareSelected() {
    if (busy || exportDeckIds.length !== 2) return;
    setBusy("Comparaison des decks…");
    try {
      setComparison((await Promise.all(exportDeckIds.map(readExportDeck))) as [any, any]);
    } catch (e: any) {
      setLibraryError(e.message);
    } finally {
      setBusy("");
    }
  }
  const [undo, setUndo] = useState<{ label: string; entries: Entry[]; deckId: string } | null>(null);
  const [deckView, setDeckView] = useStoredState("atelier.deckView", { sort: "type", hideDisabled: false });
  const [sheetRange, setSheetRange] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]),
    [name, setName] = useState("Mon deck de test"),
    [settings, setSettings] = useState<Settings>(defaults);
  const [hydrated, setHydrated] = useState(false),
    [saved, setSaved] = useState("Chargement…");
  const [catalogInfo, setCatalogInfo] = useState<CatalogStatus>();
  const cardSearch = useCardSearch(setCatalogInfo);
  const search = cardSearch.search;
  const [serverDown, setServerDown] = useState(false);
  const [closed, setClosed] = useState(false);
  const checkServer = useRef<() => void>(() => {});
  const [catalogRefreshing, setCatalogRefreshing] = useState(false);
  const [readingCard,setReadingCard]=useState<CardData|null>(null);
  const dragging=useRef<any>(null);
  const [draggingEntry,setDraggingEntry]=useState(false);
  const [deleteHover,setDeleteHover]=useState(false);
  const [dropSection,setDropSection]=useState<string|null>(null);
  function startDrag(event:React.DragEvent,payload:any) {
    if(busy){event.preventDefault();return;}
    dragging.current=payload;
    setDraggingEntry(payload.kind==='entry');
    event.dataTransfer.setData('application/x-atelier-card',payload.kind);
    event.dataTransfer.effectAllowed=payload.kind==='entry'?'move':'copy';
  }
  function finishDrag(){dragging.current=null;setDropSection(null);setDraggingEntry(false);setDeleteHover(false);}
  function outsideSections(target:EventTarget) {
    return target instanceof Element && !target.closest('.deck-section, [role="dialog"]');
  }
  function outsideDrag(event:React.DragEvent) {
    if(!dragging.current||busy)return;
    const outside=outsideSections(event.target);
    setDeleteHover(outside && dragging.current.kind==='entry');
    if(outside){event.preventDefault();setDropSection(null);event.dataTransfer.dropEffect=dragging.current.kind==='entry'?'move':'none';}
  }
  function outsideDrop(event:React.DragEvent) {
    if(!outsideSections(event.target))return;
    const payload=dragging.current;
    if(!payload)return;
    event.preventDefault();finishDrag();
    if(busy||payload.kind!=='entry')return;
    const removed=entries.find(e=>e.key===payload.key);
    if(removed)removeEntry(removed);
  }
  function dropCard(event:React.DragEvent,section:string) {
    event.preventDefault();event.stopPropagation();const payload=dragging.current;finishDrag();
    if(busy||!payload)return;
    try {
      if(payload.kind==='entry'){
        setEntries(current=>current.some(e=>e.key===payload.key)?moveEntry(current,payload.key,section):current);
        setMessage(`Carte et exemplaires déplacés vers ${sectionTitle(section)}.`);
      }else if(payload.kind==='search')addCard(payload.card,payload.quantity,section);
    }catch(e:any){setError(e.message);}
  }
  const [banlist,setBanlist]=useState<any>(null);
  const [banBusy,setBanBusy]=useState(false);
  async function updateBanlist() {
    setBanBusy(true);
    try {
      const r=await fetch('/api/banlist/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      const value=await r.json();if(!r.ok)throw Error(value.error||'Banlist indisponible.');setBanlist(value);
    }catch(e:any){setBanlist((old:any)=>({...old,error:e.message,stale:true}));}finally{setBanBusy(false);}
  }
  useEffect(()=>{
    const controller=new AbortController();setBanBusy(true);
    fetch('/api/banlist',{signal:controller.signal}).then(async r=>{if(!r.ok)throw Error('Banlist indisponible.');return r.json();}).then(setBanlist).catch(e=>{if(e.name!=='AbortError')setBanlist({available:false,error:e.message});}).finally(()=>{if(!controller.signal.aborted)setBanBusy(false);});
    return ()=>controller.abort();
  },[]);
  const [view, setView] = useState<"cards" | "pages" | "stats">("cards"),
    [page, setPage] = useState(0),
    [pictures, setPictures] = useState<Record<string, Picture>>({}),
    [renderRevision, setRenderRevision] = useState(0);
  const { favoriteIds, favoriteCards, recentCards, toggleFavorite, noteAdded, anticipated, setAnticipated } = usePreferences((message) => setError(message));
  // "next": preview the deck with the next official list, or with announced changes.
  const [banView, setBanView] = useStoredState<"current" | "next">("atelier.banView", "current");
  const projected = projectedBanlist(banlist, anticipated);
  const shownBanlist = banView === "next" && projected ? projected : banlist;
  const restrictionWarnings = deckRestrictions(entries, shownBanlist);
  const banChanges = banlistChanges(entries, banlist, projected);
  const [busy, setBusy] = useState(""),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [editor, setEditor] = useState<Entry>(),
    [dialog, setDialog] = useState<
      "import" | "help" | "clear" | "library" | "transfer" | "quit" | "list" | "announced" | "browser" | "test" | "cut" | "lan" | null
    >(null),
    [importText, setImportText] = useState(""),
    [importErrors, setImportErrors] = useState<string[]>([]);
  const importFile = useRef<HTMLInputElement>(null),
    searchInput = useRef<HTMLInputElement>(null);
  const count = entries.reduce((s, e) => s + e.quantity, 0),
    pageCount = Math.ceil(printableEntries(entries).reduce((n,e)=>n+e.quantity,0) / 9) * (settings.duplex ? 2 : 1);
  const readyCount = entries.filter(
    (e) =>
      pictures[e.key]?.signature === renderKey(e, 350, settings.mark) && pictures[e.key]?.result,
  ).length;
  const sheetTotal = Math.ceil(printableEntries(selectedEntries(entries, exportSelections[deckId])).reduce((n, e) => n + e.quantity, 0) / 9);
  let sheetRangeError = "";
  try {
    parseSheetRange(sheetRange, sheetTotal);
  } catch (e: any) {
    sheetRangeError = e.message;
  }
  const canExport =
    printableEntries(selectedEntries(entries,exportSelections[deckId])).length > 0 && !busy;
  const previewPlan = useMemo(
    () => printPages(entries, settings),
    [entries, settings],
  )[page];
  useEffect(() => {
    loadWorkspace()
      .then((data) => {
        if (data) {
          const v = validateWorkspace(data);
          setEntries(v.entries);
          setName(v.name);
          setSettings(v.settings);
          setDeckId(data.deckId);
        }
      })
      .catch(() =>
        setError(
          "La sauvegarde locale n’a pas pu être restaurée. Vous pouvez ouvrir un fichier de deck.",
        ),
      )
      .finally(() => setHydrated(true));
  }, []);
  useEffect(() => {
    if (!hydrated || !deckId || busy) return;
    setSaved("Enregistrement…");
    let active = true;
    const t = setTimeout(
      () =>
        saveWorkspace({ version: 1, deckId, entries, name, settings }).then(
          (value: any) => {
            if (value?.recreated) {
              setDeckId(value.id);
              setMessage("Le fichier de ce deck avait disparu : il a été réenregistré comme nouveau deck, sans perte.");
            }
            if (active) setSaved("Enregistré sur cet appareil");
          },
          (e) => {
            if (active) {
              setSaved("Sauvegarde locale indisponible");
              setError(e.message);
            }
          },
        ),
      400,
    );
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [entries, name, settings, hydrated, deckId, busy]);
  const persistCurrent = () =>
    deckId
      ? saveWorkspace({ version: 1, deckId, entries, name, settings })
      : Promise.resolve();
  function activateDeck(data: any) {
    const value = validateWorkspace(data);
    setDeckId(data.deckId);
    setEntries(value.entries);
    setName(value.name);
    setSettings(value.settings);
    setPage(0);
    setPictures({});
    setPrintUrl("");
    setSheetRange("");
    setUndo(null);
    setError("");
  }
  async function showLibrary() {
    setExportDeckIds([]);
    setDeckAction(null);
    setLibraryError("");
    setBusy("Ouverture de la bibliothèque…");
    try {
      await persistCurrent();
      setLibraryDecks(await listDecks());
      setDialog("library");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  async function switchDeck(id: string) {
    setBusy("Ouverture du deck…");
    try {
      await persistCurrent();
      activateDeck(await loadDeck(id));
      setDialog(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  async function manageDeck(deck: any) {
    if (!deckAction || busy) return;
    const kind = deckAction.kind;
    if (kind === "rename" && !renameValue.trim()) return;
    setBusy(kind === "rename" ? "Renommage du deck…" : "Suppression du deck…");
    setLibraryError("");
    try {
      await persistCurrent();
      if (kind === "rename") {
        const updated = await renameDeck(
          deck.id,
          renameValue.trim(),
          deck.revision,
        );
        if (deck.id === deckId) setName(updated.name);
      } else {
        await deleteDeck(deck.id, deck.revision);
        if (deck.id === deckId) {
          setDeckId("");
          setEntries([]);
          setName("Nouveau deck");
          setPictures({});
          setPrintUrl("");
          const remaining = await listDecks();
          activateDeck(
            remaining.length
              ? await loadDeck(remaining[0].id)
              : await createDeck({
                  name: "Nouveau deck",
                  entries: [],
                  settings,
                }),
          );
        }
      }
      setDeckAction(null);
      setLibraryDecks(await listDecks());
      setMessage(kind === "rename" ? "Deck renommé." : "Deck supprimé.");
    } catch (e: any) {
      setLibraryError(e.message);
    } finally {
      setBusy("");
    }
  }
  async function newDeck(duplicate = false) {
    setBusy("Création du deck…");
    try {
      await persistCurrent();
      activateDeck(
        await createDeck({
          name: duplicate
            ? `${name.slice(0, 70)} — copie`
            : newDeckName.trim() || "Nouveau deck",
          entries: duplicate ? entries : [],
          settings,
        }),
      );
      setDialog(null);
      setMessage(
        duplicate
          ? "Copie créée. Le deck original est conservé."
          : "Nouveau deck créé.",
      );
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 10000);
    return () => clearTimeout(t);
  }, [undo]);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== "z") return;
      // Text fields keep their own undo; dialogs keep their own state.
      if (target.closest("input, textarea, select, [contenteditable], dialog")) return;
      if (undo) {
        event.preventDefault();
        restoreUndo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 4500);
    return () => clearTimeout(t);
  }, [message]);
  useEffect(() => {
    const controller = new AbortController();
    const update = () =>
      fetch("/api/catalog/status", { signal: controller.signal })
        .then((r) => {
          if (!r.ok) throw new Error("Catalogue indisponible.");
          return r.json();
        })
        .then((info) => {
          setCatalogInfo(info);
          setServerDown(false);
        })
        .catch((e) => {
          // A network failure (not an HTTP error) means the local server stopped.
          if (e.name === "TypeError") setServerDown(true);
          if (e.name !== "AbortError")
            setCatalogInfo((previous) =>
              previous
                ? {
                    ...previous,
                    state: "offline",
                    error: "Serveur indisponible. Votre deck est conservé.",
                  }
                : undefined,
            );
        });
    update();
    checkServer.current = update;
    const timer = setInterval(update, 60000);
    window.addEventListener("focus", update);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  async function quit() {
    setBusy("Fermeture d’Atelier Proxy…");
    try {
      await persistCurrent();
      await post("/api/shutdown");
      setDialog(null);
      setClosed(true);
      // Closes the --app window opened by the launcher when the browser allows it.
      setTimeout(() => window.close(), 400);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  async function refreshCatalog() {
    setCatalogRefreshing(true);
    try {
      const response = await fetch("/api/catalog/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const info = await response.json();
      if (!response.ok)
        throw new Error(info.error || "Actualisation impossible.");
      setCatalogInfo(info);
      cardSearch.refresh();
    } catch (e: any) {
      cardSearch.setWarning(e.message);
    } finally {
      setCatalogRefreshing(false);
    }
  }
  useEffect(() => {
    let active = true;
    // Finished cards are shown in small batches: one re-render per batch rather
    // than per card keeps typing and scrolling fluid while a deck is composed.
    let batch: Record<string, Picture> = {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      timer = undefined;
      const ready = batch;
      batch = {};
      if (active && Object.keys(ready).length) setPictures((p) => ({ ...p, ...ready }));
    };
    const show = (key: string, picture: Picture) => {
      batch[key] = picture;
      timer ??= setTimeout(flush, 120);
    };
    (async () => {
      // Compose in the order cards are displayed: the top of the deck appears first.
      for (const entry of SECTIONS.flatMap((s) => entriesForSection(entries, s, deckView))) {
        if (!active) return;
        const signature = renderKey(entry, 350, settings.mark);
        if (pictures[entry.key]?.signature === signature && pictures[entry.key]?.result) continue;
        try {
          show(entry.key, { signature, result: await renderCard(entry, 350, settings.mark) });
        } catch (e: any) {
          show(entry.key, { signature, error: e.message });
        }
        // Let the browser handle input between two compositions.
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      flush();
    })();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [entries, renderRevision, settings.mark]);
  useEffect(
    () => setPage((p) => Math.max(0, Math.min(p, pageCount - 1))),
    [pageCount],
  );
  function addCard(card: CardData, quantity = 1, destination = sectionOf({card})) {
    try {
      cardFields(card);
      if (count + quantity > MAX_DECK_SIZE)
        throw new Error(`Limite de ${MAX_DECK_SIZE} cartes par deck.`);
      const found = entries.find(
        (e) =>
          e.card.id === card.id &&
          (e.card.languageChoice || 'fr') === (card.languageChoice || 'fr') &&
          sectionOf(e) === destination &&
          !e.disabled &&
          !e.customArt &&
          e.artId === card.card_images[0]?.id,
      );
      if (found && found.quantity + quantity > 99)
        throw new Error("Maximum 99 exemplaires par ligne.");
      setEntries((current) =>
        found
          ? current.map((e) =>
              e.key === found.key
                ? { ...e, quantity: e.quantity + quantity }
                : e,
            )
          : [
              ...current,
              {
                key: crypto.randomUUID(),
                card,
                quantity,
                section: destination,
                artId: card.card_images[0].id,
              },
            ],
      );
      noteAdded(card);
      setMessage(`${quantity} × ${card.name} ajouté${quantity > 1 ? "s" : ""}`);
    } catch (e: any) {
      setError(e.message);
    }
  }
  // Removals keep the previous entries for "Annuler" / Ctrl+Z (one level, this deck only).
  function changeWithUndo(next: Entry[], label: string) {
    setUndo({ label, entries, deckId });
    setEntries(next);
  }
  function removeEntry(entry: Entry) {
    changeWithUndo(
      entries.filter((e) => e.key !== entry.key),
      `${entry.card.name} : ${entry.quantity} exemplaire${entry.quantity > 1 ? "s" : ""} retiré${entry.quantity > 1 ? "s" : ""}.`,
    );
  }
  function restoreUndo() {
    if (!undo || undo.deckId !== deckId || busy) return;
    setEntries(undo.entries);
    setUndo(null);
    setMessage("Suppression annulée.");
  }
  function quantity(key: string, n: number) {
    const entry = entries.find((e) => e.key === key)!;
    if (count - entry.quantity + n > MAX_DECK_SIZE) {
      setError(`Limite de ${MAX_DECK_SIZE} cartes.`);
      return;
    }
    setEntries(entries.map((e) => (e.key === key ? { ...e, quantity: n } : e)));
  }
  function startFirstSearch() {
    searchInput.current?.focus();
    search("Floraison de Cendres");
  }
  async function example() {
    setBusy("Chargement du deck découverte…");
    setError("");
    try {
      const r = await api(`ids=${sampleIds.join(",")}`);
      if (r.data.length !== sampleIds.length)
        throw new Error(
          "Le deck découverte est incomplet dans le catalogue. Utilisez la recherche.",
        );
      setEntries(
        r.data.map((card) => ({
          key: crypto.randomUUID(),
          card,
          quantity: 1,
          artId: card.card_images[0].id,
        })),
      );
      setName("Deck découverte");
      setMessage("Neuf cartes pour découvrir les différents cadres.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  async function importList() {
    setBusy("Recherche des cartes de la liste…");
    setImportErrors([]);
    try {
      const lines = parseDeckText(importText);
      if (!lines.length) throw new Error("Saisissez au moins une carte.");
      if (lines.length > 180) throw new Error("La liste est trop longue.");
      const next = [...entries],
        failed: string[] = [],
        unresolved: string[] = [];
      let unresolvedHeading = "";
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        setBusy(`Recherche ${i + 1}/${lines.length}…`);
        try {
          const r = await api(`q=${encodeURIComponent(line.name)}`);
          const card = r.data.find(
            (c) =>
              normalize(c.name) === normalize(line.name) ||
              normalize(c.name_en) === normalize(line.name) ||
              c.aliases?.some(
                (alias: string) => normalize(alias) === normalize(line.name),
              ) ||
              String(c.id) === line.name,
          );
          if (!card)
            throw new Error(
              r.data.length
                ? `Nom exact requis. Suggestions : ${r.data
                    .slice(0, 3)
                    .map((c) => c.name)
                    .join(" ; ")}`
                : "Aucune carte trouvée.",
            );
          cardFields(card);
          // A heading in the list ("Side Deck") wins over the automatic Main/Extra choice.
          const section = (line as any).section || sectionOf({ card });
          const found = next.find((e) => e.card.id === card.id && !e.customArt && (e.card.languageChoice || 'fr') === (card.languageChoice || 'fr') && sectionOf(e) === section);
          if (found) {
            const at = next.indexOf(found);
            next[at] = { ...found, quantity: found.quantity + line.quantity };
          } else
            next.push({
              key: crypto.randomUUID(),
              card,
              quantity: line.quantity,
              section,
              artId: card.card_images[0].id,
            });
        } catch (e: any) {
          failed.push(`${line.name} : ${e.message}`);
          // Keep the section heading so the corrected list lands in the same section.
          const heading = (line as any).section ? sectionTitle((line as any).section) : "";
          if (heading && unresolvedHeading !== heading) unresolved.push(heading);
          unresolvedHeading = heading;
          unresolved.push(`${line.quantity}x ${line.name}`);
        }
      }
      expandDeck(next);
      setEntries(next);
      setImportErrors(failed);
      setImportText(unresolved.join("\n"));
      if (!failed.length) {
        setDialog(null);
        setMessage("Liste ajoutée au deck.");
      }
    } catch (e: any) {
      setImportErrors([e.message]);
    } finally {
      setBusy("");
    }
  }
  async function openDeck(file?: File) {
    if (!file) return;
    setBusy("Import du deck…");
    try {
      setTransferError('');setIncomingDecks([]);setIncomingRemote(null);
      if (file.size > 50 * 1024 * 1024)
        throw new Error("Le fichier dépasse 50 Mo.");
      if(/\.ydk$/i.test(file.name))setIncomingRemote(parseYdk(await file.text(),file.name.replace(/\.ydk$/i,'')));
      else {
        const values=/\.zip$/i.test(file.name)?await unpackDecks(await file.arrayBuffer()):[JSON.parse(await file.text())];
        setIncomingDecks(values.map((v:any)=>validateWorkspace(v)));
      }
      setIncludedSections(['main','extra','side']);setDialog('transfer');
    } catch (e: any) {
      setError(e.message);
      setTransferError(e.message);
    } finally {
      if (importFile.current) importFile.current.value = "";
      setBusy("");
    }
  }
  function showTransfer() {
    setError('');setIncomingDecks([]);setIncomingRemote(null);setTransferError('');setIncludedSections(['main','extra','side']);setDialog('transfer');
  }
  async function inspectDeckLink() {
    setBusy('Lecture du deck partagé…');setTransferError('');setIncomingDecks([]);setIncomingRemote(null);
    try {
      const response=await fetch('/api/deck-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:transferUrl})});
      const body=await response.json();if(!response.ok)throw Error(body.error);
      setIncomingRemote(body);setIncludedSections(['main','extra','side']);
    }catch(e:any){setTransferError(e.message);}finally{setBusy('');}
  }
  async function confirmTransfer() {
    setBusy('Import des decks…');setTransferError('');
    try {
      let values=incomingDecks;
      if(incomingRemote){
        const payload={...incomingRemote,missingLanguage};for(const section of SECTIONS)if(!includedSections.includes(section))payload[section]=[];
        const response=await fetch('/api/deck-resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
        const body=await response.json();if(!response.ok)throw Error(body.error);
        values=[{...body,settings}];
      }
      const validated=values.map(v=>validateWorkspace({...v,entries:v.entries.filter((e:any)=>includedSections.includes(sectionOf(e))).map((e:any)=>({...e,key:crypto.randomUUID(),section:sectionOf(e)}))}));
      if(!validated.length || validated.every(v=>!v.entries.length))throw Error('Aucune carte dans les sections sélectionnées.');
      await persistCurrent();
      const created=await importDecks(validated);
      activateDeck(created[created.length-1]);setIncomingDecks([]);setIncomingRemote(null);setDialog(null);
      setMessage(`${created.length} deck(s) importé(s) dans la bibliothèque.`);
    }catch(e:any){setTransferError(e.message);}finally{setBusy('');}
  }
  // Deck browser: resolve the found lists in French, then add a new library deck.
  const [browserError, setBrowserError] = useState("");
  async function importFoundDeck(found: FoundDeck, sections: string[], missingLanguage: string) {
    setBusy("Import du deck…");
    setBrowserError("");
    try {
      const payload: any = { name: [found.name, found.author].filter(Boolean).join(" · ").slice(0, 80), missingLanguage };
      for (const s of SECTIONS) payload[s] = sections.includes(s) ? found.sections[s as "main"] : [];
      const body = await post("/api/deck-resolve", payload);
      const [value] = [validateWorkspace({ ...body, settings, entries: body.entries.map((e: any) => ({ ...e, key: crypto.randomUUID() })) })];
      await persistCurrent();
      const created = await importDecks([value]);
      activateDeck(created[0]);
      setDialog(null);
      setView("cards");
      setMessage(`« ${value.name} » importé depuis ${found.source === "mdm" ? "Master Duel Meta" : "YGOPRODeck"}.`);
    } catch (e: any) {
      setBrowserError(
        /français/.test(e.message) && missingLanguage === "fr"
          ? e.message + " Choisissez « Anglais original » pour ces cartes, puis réessayez."
          : e.message,
      );
    } finally {
      setBusy("");
    }
  }
  async function reloadDeckTexts() {
    if(busy||!entries.length)return;
    setBusy('Actualisation des sources et des textes du deck…');setError('');
    try {
      const response=await fetch('/api/deck-refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({entries})});
      const result=await response.json();if(!response.ok)throw Error(result.error);
      const checked=validateWorkspace({name,entries:result.entries,settings});
      setEntries(checked.entries);
      setMessage(`${result.updated} carte(s) actualisée(s), dont ${result.official} passée(s) au français officiel. Illustrations et réglages conservés.`);
      if(result.warnings?.length)setError(result.warnings.join(' '));
    }catch(e:any){setError(e.message);}finally{setBusy('');}
  }
  async function shareDecks(ids?:string[]) {
    if(busy)return;
    setBusy('Création du fichier de partage…');setError('');setLibraryError('');
    try{
      // Export the visible snapshot even if a save conflict prevents persistence.
      const current={name,entries,settings};
      const decks=(ids ? await Promise.all(ids.map(async id=>selectForExport(await readExportDeck(id),id))) : [selectForExport(current,deckId)]).filter(d=>d.entries.length);
      if(!decks.length)throw Error('Aucune carte sélectionnée pour cet export.');
      const bytes=await packDecks(decks);
      if(bytes.length>50*1024*1024)throw Error('Le partage dépasse 50 Mo à cause des illustrations personnelles. Exportez moins de decks à la fois.');
      download(new Blob([bytes as BlobPart],{type:'application/zip'}),`${decks.length===1?fileName(decks[0].name):'decks-partages'}.atelier.zip`);
      setMessage(`Partage téléchargé : ${(bytes.length/1024).toFixed(1)} Ko, ${decks.length} deck(s).`);
    }catch(e:any){setError(e.message);setLibraryError(e.message);}finally{setBusy('');}
  }
  async function prepareImages(snapshot: Entry[], options = settings) {
    const images = new Map<string, Rendered>();
    for (let i = 0; i < snapshot.length; i++) {
      setBusy(`Préparation des cartes ${i + 1}/${snapshot.length}…`);
      if (!images.has(snapshot[i].key))
        images.set(snapshot[i].key, await renderCard(snapshot[i], options.dpi, options.mark));
    }
    if (options.duplex) images.set(CARD_BACK_KEY, await loadCardBack());
    return images;
  }
  async function exportSelectedDecks() {
    if (busy || !exportDeckIds.length) return;
    const ids = [...exportDeckIds];
    const options = { ...settings, name: 'Decks regroupés' };
    setBusy('Préparation des decks…');
    setLibraryError('');
    let handle: any;
    try {
      if ('showSaveFilePicker' in window)
        handle = await (window as any).showSaveFilePicker({
          suggestedName: 'decks-regroupes.pdf',
          types: [{ description: 'PDF de plusieurs decks', accept: { 'application/pdf': ['.pdf'] } }],
        });
      await persistCurrent();
      const decks = [];
      for (const id of ids) {const selected=selectForExport(await readExportDeck(id),id);selected.entries=printableEntries(selected.entries);if(selected.entries.length)decks.push(selected);}
      if(!decks.length)throw Error('Aucune carte sélectionnée pour cet export.');
      const bytes = await createCombinedPdf(decks, options, async (sheet: Entry[]) =>
        prepareImages(sheet, options));
      const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
      if (handle) {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
      } else download(blob, 'decks-regroupes.pdf');
      setMessage(`${decks.length} decks exportés dans un seul PDF.`);
      setDialog(null);
    } catch (e: any) {
      if (e.name !== 'AbortError') setLibraryError(`Export interrompu : ${e.message}`);
    } finally { setBusy(''); }
  }
  // Sheets of a printable snapshot, and the entries that appear on chosen sheets.
  const sheetsOf = (snapshot: Entry[]) => Math.ceil(expandDeck(snapshot).length / 9);
  function onSheets(snapshot: Entry[], sheets: Set<number> | null) {
    if (!sheets) return snapshot;
    const keys = new Set(expandDeck(snapshot).filter((_, i) => sheets.has(Math.floor(i / 9))).map((e) => e.key));
    return snapshot.filter((e) => keys.has(e.key));
  }
  async function downloadCalibration() {
    try {
      const bytes = await createCalibrationPdf(settings);
      download(new Blob([bytes as BlobPart], { type: "application/pdf" }), "calibration-recto-verso.pdf");
      setMessage("Feuille de calibration téléchargée : imprimez ses 2 pages en recto-verso.");
    } catch (e: any) {
      setError(e.message);
    }
  }
  // Cutting machines: plain sheets (or registration marks), cut paths, or one PNG per card.
  async function exportCutFiles(machine: string) {
    const snapshot = printableEntries(selectedEntries(entries, exportSelections[deckId]));
    if (!snapshot.length) return setError("Aucune carte sélectionnée pour cet export.");
    let handle: any;
    try {
      if ("showSaveFilePicker" in window)
        handle = await (window as any).showSaveFilePicker({ suggestedName: `${fileName(name)}-${machine}.zip`, types: [{ description: "Fichiers de découpe", accept: { "application/zip": [".zip"] } }] });
    } catch (e: any) {
      if (e.name !== "AbortError") setError("Le dossier de destination n’a pas pu être ouvert.");
      return;
    }
    setBusy("Préparation des fichiers de découpe…");
    setError("");
    try {
      const sheets = parseSheetRange(sheetRange, sheetsOf(snapshot));
      const cut = { ...settings, marks: false, trimHints: false, stripLines: false, duplex: false };
      const chosen = onSheets(snapshot, sheets);
      const images = await prepareImages(chosen, cut);
      const zip = new JSZip();
      const fronts = printPages(snapshot, cut).filter((p) => !sheets || sheets.has(p.sheet));
      const copies = fronts.reduce((n, p) => n + p.items.length, 0);
      const grid = layout(cut.gap);
      if (machine === "cricut") {
        // Quantities on the chosen sheets, one rounded transparent PNG per card.
        const counts = new Map<string, number>();
        for (const p of fronts) for (const { entry } of p.items) counts.set(entry.key, (counts.get(entry.key) || 0) + 1);
        let index = 0;
        for (const entry of chosen) {
          const image = images.get(entry.key);
          if (!image || !counts.get(entry.key)) continue;
          setBusy(`Image ${index + 1}/${counts.size}…`);
          const bitmap = await createImageBitmap(new Blob([image.bytes as BlobPart], { type: "image/png" }));
          const canvas = document.createElement("canvas");
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const ctx = canvas.getContext("2d")!;
          ctx.beginPath();
          ctx.roundRect(0, 0, bitmap.width, bitmap.height, (bitmap.width * CARD_CORNER_RADIUS_MM) / 59);
          ctx.clip();
          ctx.drawImage(bitmap, 0, 0);
          const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(Error("Image impossible à créer."))), "image/png"));
          zip.file(`cartes/${cricutFileName(index++, counts.get(entry.key)!, entry.card.name)}`, png);
        }
      } else {
        setBusy("Création des planches…");
        zip.file(machine === "silhouette" ? "planches-silhouette.pdf" : "planches.pdf", await createPdf(snapshot, images, { ...cut, name, sheets: sheets && [...sheets], machine: true, registration: machine === "silhouette" }));
        zip.file("decoupe-9-cartes.svg", cutSvg(grid));
        if (machine !== "scanncut") zip.file("decoupe-9-cartes.dxf", cutDxf(grid));
        const last = fronts[fronts.length - 1];
        if (last && last.items.length < 9) {
          const rects = last.items.map((i) => i.rect);
          zip.file("decoupe-derniere-planche.svg", cutSvg(rects));
          if (machine !== "scanncut") zip.file("decoupe-derniere-planche.dxf", cutDxf(rects));
        }
      }
      zip.file("LISEZ-MOI.txt", machineGuide(machine, { cards: copies, sheets: fronts.length, left: grid[0].x, top: grid[0].y }));
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      if (handle) {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
      } else download(blob, `${fileName(name)}-${machine}.zip`);
      setDialog(null);
      setMessage("Fichiers de découpe créés. Suivez LISEZ-MOI.txt et testez une première planche.");
    } catch (e: any) {
      setError(`Export interrompu : ${e.message}`);
    } finally {
      setBusy("");
    }
  }
  async function exportZip() {
    let handle: any;
    try {
      if ("showSaveFilePicker" in window)
        handle = await (window as any).showSaveFilePicker({
          suggestedName: `${fileName(name)}.zip`,
          types: [
            {
              description: "Planches PDF dans une archive ZIP",
              accept: { "application/zip": [".zip"] },
            },
          ],
        });
    } catch (e: any) {
      if (e.name !== "AbortError")
        setError("Le dossier de destination n’a pas pu être ouvert.");
      return;
    }
    const sharedSnapshot = selectedEntries(entries,exportSelections[deckId]);
    const snapshot = printableEntries(sharedSnapshot);
    if(!sharedSnapshot.length){setError('Aucune carte sélectionnée pour cet export.');return;}
    setBusy("Préparation de l’archive…");
    setError("");
    try {
      const sheets = parseSheetRange(sheetRange, sheetsOf(snapshot));
      const images = await prepareImages(onSheets(snapshot, sheets));
      const options = { ...settings, name, sheets: sheets && [...sheets] };
      const zip = new JSZip();
      if(snapshot.length)zip.file(
        `${fileName(name)}.pdf`,
        await createPdf(snapshot, images, options),
      );
      for (let p = 0; p < sheetsOf(snapshot); p++) {
        if (sheets && !sheets.has(p)) continue;
        setBusy(`Création de la planche ${p + 1}…`);
        zip.file(
          `planches/planche-${String(p + 1).padStart(2, "0")}.pdf`,
          await createPdf(snapshot, images, options, p),
        );
      }
      zip.file(
        "deck.json",
        JSON.stringify(
          { version: 1, name, entries: sharedSnapshot, settings },
          null,
          2,
        ),
      );
      zip.file(
        "LIRE-AVANT-IMPRESSION.txt",
        `Papier A4 portrait. Taille réelle / 100 %. Désactiver Ajuster à la page, les en-têtes et les pieds de page du navigateur. Chaque carte mesure 59 x 86 mm. Vérifiez la réglette de 50 mm sur une première feuille.\n\nFond perdu ${settings.bleedStyle === "edge" ? "par prolongement des bordures" : "noir"} : ${settings.bleed} mm par côté, à l'extérieur du format final. Découpez à 59 x 86 mm selon les repères ou une matrice de cette taille, jamais selon le bord extérieur du fond perdu. L'image de la carte n'est ni agrandie ni réduite.\n\n${settings.duplex ? `RECTO-VERSO : retourner sur les bords ${settings.flip === "short" ? "courts" : "longs"} dans le pilote de l'imprimante. Le PDF alterne recto 1, verso 1, recto 2, verso 2, etc. Chaque fichier du dossier planches contient une paire recto/verso, même pour une feuille incomplète. Les positions sont retournées, jamais l'image en miroir. Le même fond perdu est appliqué aux deux faces. Vérifiez l'alignement par transparence sur une première feuille ; les décalages mécaniques de l'imprimante ne sont pas corrigés automatiquement. Papier compatible recto-verso requis, pas le support siliconé d'une étiquette adhésive.\n\n` : "RECTO SEUL : désactiver le recto-verso dans le pilote.\n\n"}Résolution de composition : ${settings.dpi} ppp. Les illustrations, textures et dos restent limités par leurs fichiers sources (dos : 927 x 1353 pixels). Le texte est recomposé. PDF RVB, sans conversion CMJN ni certification PDF/X : confirmer les exigences de l'imprimeur.\n\n${sheets ? `SÉLECTION : seules les planches ${sheetRange.trim()} sont incluses dans ce ZIP.

` : ""}Le PDF principal contient toutes les pages. Le dossier planches contient les mêmes feuilles séparément. Ne pas imprimer les deux.\n\nProxies pour tests personnels. Données : YGOPRODeck. Rendu : YGO Carder (lauqerm). Modèles : Grezar, 9558able, SlackerMagician et icycatelf. Dos TCG : Konami, image issue de https://yugipedia.com/wiki/File:Back-EN.png .`,
      );
      const blob = await zip.generateAsync({
        type: "blob",
        compression: "STORE",
      });
      if (handle) {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
      } else download(blob, `${fileName(name)}.zip`);
      setMessage(
        handle
          ? "Archive enregistrée dans le dossier choisi."
          : "Archive téléchargée. Le dossier dépend des réglages du navigateur.",
      );
    } catch (e: any) {
      setError(`Export interrompu : ${e.message}`);
    } finally {
      setBusy("");
    }
  }
  async function print() {
    const snapshot = printableEntries(selectedEntries(entries,exportSelections[deckId]));
    if(!snapshot.length){setError('Aucune carte sélectionnée pour cet export.');return;}
    setBusy("Préparation de l’impression…");
    setError("");
    try {
      const sheets = parseSheetRange(sheetRange, sheetsOf(snapshot));
      const images = await prepareImages(onSheets(snapshot, sheets));
      const encoded = await Promise.all(
        Array.from(images)
          .filter(([key]) => key !== CARD_BACK_KEY)
          .map(async ([key, image]) => ({
            key,
            url: await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = reject;
              reader.readAsDataURL(
                new Blob([image.bytes as BlobPart], { type: "image/png" }),
              );
            }),
          })),
      );
      const body = JSON.stringify({
        entries: snapshot.map((e) => ({
          key: e.key,
          quantity: e.quantity,
          card: { name: e.card.name },
        })),
        images: encoded,
        settings,
        sheets: sheets && [...sheets],
      });
      if (body.length > 145 * 1024 * 1024)
        throw new Error(
          "Ces images dépassent la limite de l’impression directe. Utilisez le ZIP PDF, ou réduisez la résolution / le nombre de cartes.",
        );
      const response = await fetch("/api/print-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      const job = await response.json();
      if (!response.ok)
        throw new Error(job.error || "La planche n’a pas pu être préparée.");
      setPrintUrl(job.url);
      setMessage(
        job.opened
          ? "La fenêtre d’impression s’ouvre dans Chrome/Edge. Choisissez vos paramètres puis confirmez."
          : "Planche prête. Ouvrez le lien dans Chrome/Edge pour choisir les paramètres d’impression.",
      );
      if (job.warning) setError(job.warning);
    } catch (e: any) {
      setError(`Impression interrompue : ${e.message}`);
    } finally {
      setBusy("");
    }
  }
  const latestPicture = (e: Entry) =>
    pictures[e.key]?.signature === renderKey(e, 350, settings.mark) ? pictures[e.key] : undefined;
  return (
    <div className="app" onDragOver={outsideDrag} onDrop={outsideDrop} onDragLeave={e=>{if(!e.relatedTarget)setDeleteHover(false);}}>
      {draggingEntry && <div className={`drag-removal-hint ${deleteHover?'active':''}`} role="status"><Trash2 size={18}/><span>{deleteHover?'Relâchez pour retirer la carte et tous ses exemplaires':'Déposez hors des sections pour retirer la carte'}<small>Échap pour annuler</small></span></div>}
      {closed && (
        <div className="app-closed" role="status">
          <Power size={34} />
          <h1>Atelier Proxy est fermé.</h1>
          <p>Vos decks sont enregistrés. Vous pouvez fermer cette fenêtre, puis relancer l’application depuis le menu Démarrer.</p>
        </div>
      )}
      {serverDown && !closed && (
        <div className="server-down" role="alert">
          <span>
            Le serveur local est arrêté. Relancez Atelier Proxy depuis le menu
            Démarrer : vos decks enregistrés sont conservés.
          </span>
          <button className="button secondary" onClick={() => checkServer.current()}>
            Réessayer
          </button>
        </div>
      )}
      <header className="topbar">
        <a href="/" className="brand" aria-label="Atelier Proxy, accueil">
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <span>
            Atelier <strong>Proxy</strong>
            <small>Yu-Gi-Oh! · laboratoire de decks</small>
          </span>
        </a>
        <div className="top-actions">
          <button className="button secondary" aria-label="Explorer les decks" disabled={!hydrated || !!busy} onClick={() => setDialog("browser")}>
            <Compass size={17} />
            <span>Explorer les decks</span>
          </button>
          <div className="split-button">
            <button
              className="button secondary"
              aria-label="Mes decks"
              disabled={!hydrated || !!busy}
              onClick={showLibrary}
            >
              <FolderOpen size={17} />
              <span>Mes decks</span>
            </button>
            <RecentDecksMenu deckId={deckId} disabled={!hydrated || !!busy} onOpen={switchDeck} onLibrary={showLibrary} />
          </div>
          <span className="local-status">
            <span />
            {saved}
          </span>
          <button className="button subtle" onClick={() => setDialog("help")}>
            <CircleHelp size={17} />
            <span>Guide d’impression</span>
          </button>
          <button className="icon-button" title="Accès depuis le téléphone (Wi-Fi)" aria-label="Accès depuis le téléphone" onClick={() => setDialog("lan")}>
            <Smartphone size={18} />
          </button>
          <ThemeToggle />
          <button className="icon-button" title="Quitter Atelier Proxy" aria-label="Quitter Atelier Proxy" disabled={!!busy} onClick={() => setDialog("quit")}>
            <Power size={18} />
          </button>
        </div>
      </header>
      <main className="workspace">
        <SearchPanel search={cardSearch} searchInput={searchInput} catalogInfo={catalogInfo} catalogRefreshing={catalogRefreshing} refreshCatalog={refreshCatalog} busy={busy} onPasteList={() => { setDialog("import"); setImportErrors([]); }} startDrag={startDrag} finishDrag={finishDrag} onRead={setReadingCard} banlist={shownBanlist} addCard={addCard} favorites={favoriteIds} toggleFavorite={toggleFavorite} favoriteCards={favoriteCards} recentCards={recentCards} />
        <section className="deck-panel">
          {!hydrated && <p role="status">Chargement de votre bibliothèque…</p>}
          <div className="deck-heading">
            <div>
              <input
                className="deck-name"
                aria-label="Nom du deck"
                value={name}
                maxLength={80}
                disabled={!!busy}
                onChange={(e) => setName(e.target.value)}
              />
              <p>
                {count
                  ? `${count} carte${count > 1 ? "s" : ""} · ${entries.length} référence${entries.length > 1 ? "s" : ""} · ${pageCount} page${pageCount > 1 ? "s" : ""}${settings.duplex ? " recto-verso" : ""}`
                  : "Votre prochain deck commence ici."}
              </p>
            </div>
            <div className="deck-file-actions">
              <button className="icon-button" title="Actualiser les textes du deck : passer au français officiel disponible" aria-label="Actualiser les textes du deck" disabled={!!busy||!entries.length} onClick={reloadDeckTexts}><RotateCcw size={18}/></button>
              <button
                className="icon-button"
                title="Importer un fichier ou un lien"
                aria-label="Importer un fichier ou un lien"
                disabled={!!busy}
                onClick={showTransfer}
              >
                <FolderOpen size={18} />
              </button>
              <button
                className="icon-button"
                title="Partager ce deck (fichier léger)"
                aria-label="Partager ce deck (fichier léger)"
                disabled={!entries.length || !!busy}
                onClick={() => shareDecks()}
              >
                <Download size={18} />
              </button>
              <button
                className="icon-button"
                title="Ouvrir ce deck sur le téléphone (QR code)"
                aria-label="Ouvrir ce deck sur le téléphone"
                disabled={!entries.length || !!busy}
                onClick={() => setDialog("lan")}
              >
                <Smartphone size={18} />
              </button>
              <button
                className="icon-button"
                title="Exporter la liste (texte, .ydk, ydke://)"
                aria-label="Exporter la liste du deck"
                disabled={!entries.length || !!busy}
                onClick={() => setDialog("list")}
              >
                <FileText size={18} />
              </button>
              <input
                ref={importFile}
                type="file"
                accept=".json,.zip,.ydk,application/json,application/zip"
                hidden
                onChange={(e) => openDeck(e.target.files?.[0])}
              />
            </div>
          </div>
          <BanlistPanel banlist={banlist} projected={projected} banView={banView} setBanView={setBanView} changes={banChanges} entries={entries} banBusy={banBusy} updateBanlist={updateBanlist} onEditAnnounced={() => setDialog("announced")} />
          <div className="deck-toolbar">
            <div className="segmented" aria-label="Mode d’aperçu">
              <button
                aria-pressed={view === "cards"}
                onClick={() => setView("cards")}
              >
                <Layers3 size={15} />
                Cartes
              </button>
              <button
                aria-pressed={view === "pages"}
                onClick={() => setView("pages")}
              >
                <LayoutGrid size={15} />
                Planches A4
              </button>
              <button
                aria-pressed={view === "stats"}
                onClick={() => setView("stats")}
              >
                <BarChart3 size={15} />
                Statistiques
              </button>
            </div>
            {entries.length > 0 && (
              <button className="button secondary test-open" disabled={!!busy} onClick={() => setDialog("test")} title="Plateau de jeu solo pour tester ses mains et ses combos">
                <Gamepad2 size={15} />
                Tester le deck
              </button>
            )}
            {entries.length > 0 && (
              <button
                className="text-button"
                disabled={!!busy}
                onClick={() => setDialog("clear")}
              >
                <Trash2 size={14} />
                Vider
              </button>
            )}
          </div>
          {error && (
            <div className="notice error" role="alert">
              <span>{error}</span>
              <button
                onClick={() => setError("")}
                aria-label="Fermer le message"
              >
                <X size={17} />
              </button>
            </div>
          )}
          {!entries.length && view !== 'cards' ? (
            <DeckWelcome busy={busy} hydrated={hydrated} onSearch={startFirstSearch} onExample={example} onBrowse={() => setDialog("browser")} />
          ) : view === "cards" ? (<>
            {!entries.length && <DeckWelcome compact busy={busy} hydrated={hydrated} onSearch={startFirstSearch} onExample={example} onBrowse={() => setDialog("browser")} />}
            <DeckSections dropSection={dropSection} setDropSection={setDropSection} dragging={dragging} busy={busy} dropCard={dropCard} entries={entries} latestPicture={latestPicture} restrictionWarnings={restrictionWarnings} startDrag={startDrag} finishDrag={finishDrag} setEditor={setEditor} banlist={shownBanlist} banChanges={banChanges} quantity={quantity} removeEntry={removeEntry} deckView={deckView} setDeckView={setDeckView} setRenderRevision={setRenderRevision} searchInput={searchInput} q={cardSearch.q} search={search} /></>
          ) : view === "stats" ? (
            <StatsView entries={entries} />
          ) : !pageCount ? <p className="fine">Toutes les cartes sont désactivées. Réactivez une carte dans l’onglet Cartes pour afficher les planches.</p> : (
            <SheetPreview page={page} pageCount={pageCount} setPage={setPage} settings={settings} previewPlan={previewPlan} latestPicture={latestPicture} />
          )}
        </section>
        <PrintPanel onCutFiles={() => setDialog("cut")} onCalibration={downloadCalibration} sheetRange={sheetRange} setSheetRange={setSheetRange} sheetTotal={sheetTotal} sheetRangeError={sheetRangeError} settings={settings} setSettings={setSettings} busy={busy} setPage={setPage} entries={entries} exportSelections={exportSelections} deckId={deckId} editExportSelection={editExportSelection} readyCount={readyCount} canExport={canExport} print={print} exportZip={exportZip} printUrl={printUrl} setDialog={setDialog} />
      </main>
      {busy && (
        <div className="busy-bar" role="status">
          <LoaderCircle className="spin" size={18} />
          {busy}
        </div>
      )}
      {undo && undo.deckId === deckId && (
        <div className="toast undo-toast" role="status">
          <Trash2 size={16} />
          <span>{undo.label}</span>
          <button className="text-button" onClick={restoreUndo}>
            Annuler
          </button>
          <small>Ctrl+Z</small>
        </div>
      )}
      {message && !undo && (
        <div className="toast" role="status">
          <Check size={16} />
          {message}
        </div>
      )}
      {editor && (
        <ArtEditor
          mark={settings.mark}
          entry={editor}
          onClose={() => setEditor(undefined)}
          onSave={(e) => {
            setEntries(entries.map((c) => (c.key === e.key ? e : c)));
            setEditor(undefined);
          }}
        />
      )}
      {readingCard&&<CardDetailsDialog card={readingCard} onClose={()=>setReadingCard(null)} favorite={favoriteIds.has(readingCard.id)} onToggleFavorite={toggleFavorite} onAdd={(card: CardData) => addCard(card)} busy={busy} />}
      {selectionEditor && <ExportSelectionDialog selectionEditor={selectionEditor} setSelectionEditor={setSelectionEditor} setExportSelections={setExportSelections} />}
      {dialog === "library" && !selectionEditor && <LibraryDialog selectionEditor={selectionEditor} busy={busy} setDialog={setDialog} showTransfer={showTransfer} newDeck={newDeck} newDeckName={newDeckName} setNewDeckName={setNewDeckName} settings={settings} exportDeckIds={exportDeckIds} setExportDeckIds={setExportDeckIds} libraryDecks={libraryDecks} exportSelectedDecks={exportSelectedDecks} shareDecks={shareDecks} libraryError={libraryError} setLibraryError={setLibraryError} exportSelections={exportSelections} editExportSelection={editExportSelection} switchDeck={switchDeck} deckId={deckId} deckAction={deckAction} setDeckAction={setDeckAction} manageDeck={manageDeck} renameValue={renameValue} setRenameValue={setRenameValue} compareSelected={compareSelected} />}
      {dialog === 'transfer' && <TransferDialog busy={busy} setDialog={setDialog} importFile={importFile} transferUrl={transferUrl} setTransferUrl={setTransferUrl} setIncomingRemote={setIncomingRemote} setIncomingDecks={setIncomingDecks} inspectDeckLink={inspectDeckLink} incomingRemote={incomingRemote} missingLanguage={missingLanguage} setMissingLanguage={setMissingLanguage} incomingDecks={incomingDecks} includedSections={includedSections} setIncludedSections={setIncludedSections} transferError={transferError} confirmTransfer={confirmTransfer} />}
      {dialog === "import" && <ImportListDialog busy={busy} setDialog={setDialog} importText={importText} setImportText={setImportText} importErrors={importErrors} importList={importList} />}
      {dialog === "clear" && <ClearDialog count={count} onClose={() => setDialog(null)} onConfirm={() => { changeWithUndo([], `Deck vidé : ${count} carte${count > 1 ? "s" : ""} retirée${count > 1 ? "s" : ""}.`); setDialog(null); }} />}
      {dialog === "help" && <HelpDialog onClose={() => setDialog(null)} />}
      {dialog === "list" && <ExportListDialog name={name} entries={selectedEntries(entries, exportSelections[deckId])} selectionActive={exportSelections[deckId] != null} onClose={() => setDialog(null)} />}
      {comparison && <CompareDialog a={comparison[0]} b={comparison[1]} onClose={() => setComparison(null)} />}
      {dialog === "announced" && <AnnouncedDialog entries={entries} banlist={banlist} anticipated={anticipated} setAnticipated={setAnticipated} onClose={() => setDialog(null)} />}
      {dialog === "browser" && <DeckBrowser hasNextList={!!projected} busy={busy} error={browserError} onImport={importFoundDeck} onClose={() => { setDialog(null); setBrowserError(""); }} />}
      {dialog === "test" && <DeckTest entries={entries} images={Object.fromEntries(entries.map((e) => [e.key, latestPicture(e)?.result?.url]))} onClose={() => setDialog(null)} />}
      {dialog === "cut" && <CutDialog busy={busy} cards={printableEntries(selectedEntries(entries, exportSelections[deckId])).reduce((n, e) => n + e.quantity, 0)} sheets={sheetTotal} onExport={exportCutFiles} onClose={() => setDialog(null)} />}
      {dialog === "lan" && <LanDialog deckId={deckId} deckName={name} onClose={() => setDialog(null)} />}
      {dialog === "quit" && <QuitDialog busy={busy} onClose={() => setDialog(null)} onQuit={quit} />}
    </div>
  );
}
// The phone view ("À la table") is served on the same bundle under /table.
createRoot(document.getElementById("root")!).render(location.pathname.startsWith("/table") ? <TableApp /> : <App />);
