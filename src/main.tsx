import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { X, Download, Layers3, LayoutGrid, Check, LoaderCircle, Trash2, FolderOpen, CircleHelp, RotateCcw, Power } from "lucide-react";
import JSZip from "jszip";
import { normalize, parseDeckText, printPages, CARD_BACK_KEY, expandDeck, MAX_DECK_SIZE, cardFields } from "./domain.mjs";
import { renderCard, renderKey, loadCardBack, type Entry, type CardData, type Rendered } from "./render";
import { createPdf } from "./pdf.mjs";
import { createCombinedPdf } from "./multi-deck.mjs";
import { packDecks, unpackDecks, parseYdk, sectionOf, SECTIONS } from './deck-transfer.mjs';

import { moveEntry, sectionTitle } from './deck-sections.mjs';
import { deckRestrictions } from './deck-restrictions.mjs';
import { selectedEntries, printableEntries } from './export-selection.mjs';
import { loadWorkspace, saveWorkspace, listDecks, createDeck, loadDeck, renameDeck, deleteDeck, importDecks } from "./storage";
import type { Settings, Picture, CatalogStatus } from "./app/types";
import { api, post, defaults, download, fileName, searchable, validateWorkspace } from "./app/api";

import { ArtEditor } from "./app/dialogs/ArtEditor";
import { CardDetailsDialog } from "./app/dialogs/CardDetailsDialog";
import { HelpDialog } from "./app/dialogs/HelpDialog";
import { QuitDialog } from "./app/dialogs/QuitDialog";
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
  const [entries, setEntries] = useState<Entry[]>([]),
    [name, setName] = useState("Mon deck de test"),
    [settings, setSettings] = useState<Settings>(defaults);
  const [hydrated, setHydrated] = useState(false),
    [saved, setSaved] = useState("Chargement…");
  const [q, setQ] = useState(""),
    [results, setResults] = useState<CardData[]>([]),
    [totalResults, setTotalResults] = useState(0),
    [searchBusy, setSearchBusy] = useState(false),
    [searchError, setSearchError] = useState(""),
    [offset, setOffset] = useState(0),
    [searchRevision, setSearchRevision] = useState(0);
  const [catalogInfo, setCatalogInfo] = useState<CatalogStatus>();
  const [serverDown, setServerDown] = useState(false);
  const [closed, setClosed] = useState(false);
  const checkServer = useRef<() => void>(() => {});
  const [catalogRefreshing, setCatalogRefreshing] = useState(false);
  const [readingCard,setReadingCard]=useState<CardData|null>(null);
  const [completions,setCompletions]=useState<{id:number;name:string;name_en?:string}[]>([]);
  const [completionOpen,setCompletionOpen]=useState(false);
  const [completionIndex,setCompletionIndex]=useState(-1);
  const [completionApproximate,setCompletionApproximate]=useState(false);
  const showCompletions=completionOpen&&completions.length>0;
  function completeName(name:string){search(name);setCompletionOpen(false);setCompletionIndex(-1);searchInput.current?.focus();}
  useEffect(()=>{
    setCompletions([]);setCompletionIndex(-1);
    if(q.trim().length<2)return;
    const controller=new AbortController();
    const timer=setTimeout(()=>{
      fetch(`/api/cards/autocomplete?q=${encodeURIComponent(q)}`,{signal:controller.signal})
        .then(async r=>{if(!r.ok)throw Error('Suggestions indisponibles');return r.json();})
        .then(r=>{if(!controller.signal.aborted){setCompletions(r.data);setCompletionApproximate(!!r.approximate);}})
        .catch(()=>{}); // The full search remains available if suggestions fail.
    },180);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[q,searchRevision]);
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
    setEntries(current=>current.filter(e=>e.key!==payload.key));
    if(removed)setMessage(`${removed.card.name} : ${removed.quantity} exemplaire(s) retiré(s) du deck.`);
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
  const [approximateSearch,setApproximateSearch]=useState(false);
  const restrictionWarnings=deckRestrictions(entries,banlist);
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
  const [searchWarning, setSearchWarning] = useState("");
  const [searchQuantities, setSearchQuantities] = useState<
    Record<number, number>
  >({});
  const [view, setView] = useState<"cards" | "pages">("cards"),
    [page, setPage] = useState(0),
    [pictures, setPictures] = useState<Record<string, Picture>>({}),
    [renderRevision, setRenderRevision] = useState(0);
  const [busy, setBusy] = useState(""),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [editor, setEditor] = useState<Entry>(),
    [dialog, setDialog] = useState<
      "import" | "help" | "clear" | "library" | "transfer" | "quit" | null
    >(null),
    [importText, setImportText] = useState(""),
    [importErrors, setImportErrors] = useState<string[]>([]);
  const importFile = useRef<HTMLInputElement>(null),
    searchInput = useRef<HTMLInputElement>(null);
  const count = entries.reduce((s, e) => s + e.quantity, 0),
    pageCount = Math.ceil(printableEntries(entries).reduce((n,e)=>n+e.quantity,0) / 9) * (settings.duplex ? 2 : 1);
  const readyCount = entries.filter(
    (e) =>
      pictures[e.key]?.signature === renderKey(e) && pictures[e.key]?.result,
  ).length;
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
          () => {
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
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 4500);
    return () => clearTimeout(t);
  }, [message]);
  useEffect(() => {
    if (!searchable(q)) {
      setResults([]);
      setTotalResults(0);
      setSearchBusy(false);
      setSearchError("");
      setSearchWarning("");
      return;
    }
    const controller = new AbortController();
    setSearchBusy(true);
    setSearchError("");
    setSearchWarning("");
    const timer = setTimeout(
      () =>
        api(
          `q=${encodeURIComponent(q)}&offset=${offset}`,
          controller.signal,
        ).then(
          (r) => {
            setResults(r.data);
            setApproximateSearch(!!r.approximate);
            setTotalResults(r.total);
            if (r.catalog) setCatalogInfo(r.catalog);
            setSearchWarning(r.warning || "");
            setSearchBusy(false);
          },
          (e) => {
            if (e.name !== "AbortError") {
              setSearchError(e.message);
              setResults([]);
              setSearchBusy(false);
            }
          },
        ),
      300,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, offset, searchRevision]);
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
      setSearchRevision((r) => r + 1);
    } catch (e: any) {
      setSearchWarning(e.message);
    } finally {
      setCatalogRefreshing(false);
    }
  }
  useEffect(() => {
    let active = true;
    (async () => {
      for (const entry of entries) {
        if (!active) return;
        const signature = renderKey(entry);
        if (
          pictures[entry.key]?.signature === signature &&
          pictures[entry.key]?.result
        )
          continue;
        try {
          const result = await renderCard(entry);
          if (active)
            setPictures((p) => ({ ...p, [entry.key]: { signature, result } }));
        } catch (e: any) {
          if (active)
            setPictures((p) => ({
              ...p,
              [entry.key]: { signature, error: e.message },
            }));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [entries, renderRevision]);
  useEffect(
    () => setPage((p) => Math.max(0, Math.min(p, pageCount - 1))),
    [pageCount],
  );
  function search(value: string) {
    setQ(value);
    setOffset(0);
  }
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
      setMessage(`${quantity} × ${card.name} ajouté${quantity > 1 ? "s" : ""}`);
    } catch (e: any) {
      setError(e.message);
    }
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
          const found = next.find((e) => e.card.id === card.id && !e.customArt && (e.card.languageChoice || 'fr') === (card.languageChoice || 'fr') && sectionOf(e) === sectionOf({card}));
          if (found) {
            const at = next.indexOf(found);
            next[at] = { ...found, quantity: found.quantity + line.quantity };
          } else
            next.push({
              key: crypto.randomUUID(),
              card,
              quantity: line.quantity,
              artId: card.card_images[0].id,
            });
        } catch (e: any) {
          failed.push(`${line.name} : ${e.message}`);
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
        images.set(snapshot[i].key, await renderCard(snapshot[i], options.dpi));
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
      const images = await prepareImages(snapshot);
      const options = { ...settings, name };
      const zip = new JSZip();
      if(snapshot.length)zip.file(
        `${fileName(name)}.pdf`,
        await createPdf(snapshot, images, options),
      );
      for (let p = 0; p < Math.ceil(expandDeck(snapshot).length / 9); p++) {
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
        `Papier A4 portrait. Taille réelle / 100 %. Désactiver Ajuster à la page, les en-têtes et les pieds de page du navigateur. Chaque carte mesure 59 x 86 mm. Vérifiez la réglette de 50 mm sur une première feuille.\n\nFond perdu ${settings.bleedStyle === "edge" ? "par prolongement des bordures" : "noir"} : ${settings.bleed} mm par côté, à l'extérieur du format final. Découpez à 59 x 86 mm selon les repères ou une matrice de cette taille, jamais selon le bord extérieur du fond perdu. L'image de la carte n'est ni agrandie ni réduite.\n\n${settings.duplex ? `RECTO-VERSO : retourner sur les bords ${settings.flip === "short" ? "courts" : "longs"} dans le pilote de l'imprimante. Le PDF alterne recto 1, verso 1, recto 2, verso 2, etc. Chaque fichier du dossier planches contient une paire recto/verso, même pour une feuille incomplète. Les positions sont retournées, jamais l'image en miroir. Le même fond perdu est appliqué aux deux faces. Vérifiez l'alignement par transparence sur une première feuille ; les décalages mécaniques de l'imprimante ne sont pas corrigés automatiquement. Papier compatible recto-verso requis, pas le support siliconé d'une étiquette adhésive.\n\n` : "RECTO SEUL : désactiver le recto-verso dans le pilote.\n\n"}Résolution de composition : ${settings.dpi} ppp. Les illustrations, textures et dos restent limités par leurs fichiers sources (dos : 927 x 1353 pixels). Le texte est recomposé. PDF RVB, sans conversion CMJN ni certification PDF/X : confirmer les exigences de l'imprimeur.\n\nLe PDF principal contient toutes les pages. Le dossier planches contient les mêmes feuilles séparément. Ne pas imprimer les deux.\n\nProxies pour tests personnels. Données : YGOPRODeck. Rendu : YGO Carder (lauqerm). Modèles : Grezar, 9558able, SlackerMagician et icycatelf. Dos TCG : Konami, image issue de https://yugipedia.com/wiki/File:Back-EN.png .`,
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
      const images = await prepareImages(snapshot);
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
    pictures[e.key]?.signature === renderKey(e) ? pictures[e.key] : undefined;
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
          <button
            className="button secondary"
            disabled={!hydrated || !!busy}
            onClick={showLibrary}
          >
            <FolderOpen size={17} />
            Mes decks
          </button>
          <span className="local-status">
            <span />
            {saved}
          </span>
          <button className="button subtle" onClick={() => setDialog("help")}>
            <CircleHelp size={17} />
            <span>Guide d’impression</span>
          </button>
          <button className="icon-button" title="Quitter Atelier Proxy" aria-label="Quitter Atelier Proxy" disabled={!!busy} onClick={() => setDialog("quit")}>
            <Power size={18} />
          </button>
        </div>
      </header>
      <main className="workspace">
        <SearchPanel q={q} search={search} setCompletions={setCompletions} setCompletionOpen={setCompletionOpen} setCompletionIndex={setCompletionIndex} completions={completions} completionIndex={completionIndex} completeName={completeName} showCompletions={showCompletions} completionApproximate={completionApproximate} searchInput={searchInput} catalogInfo={catalogInfo} catalogRefreshing={catalogRefreshing} refreshCatalog={refreshCatalog} busy={busy} setDialog={setDialog} setImportErrors={setImportErrors} searchWarning={searchWarning} searchBusy={searchBusy} searchError={searchError} setSearchRevision={setSearchRevision} results={results} approximateSearch={approximateSearch} totalResults={totalResults} startDrag={startDrag} finishDrag={finishDrag} setReadingCard={setReadingCard} banlist={banlist} searchQuantities={searchQuantities} setSearchQuantities={setSearchQuantities} addCard={addCard} offset={offset} setOffset={setOffset} />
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
              <input
                ref={importFile}
                type="file"
                accept=".json,.zip,.ydk,application/json,application/zip"
                hidden
                onChange={(e) => openDeck(e.target.files?.[0])}
              />
            </div>
          </div>
          <div className="banlist-panel">
            <span><strong>Banlist TCG Advanced</strong>{banlist?.available ? ` · en vigueur le ${new Date(banlist.effectiveDate+'T12:00:00').toLocaleDateString('fr-FR')}` : ' · statut indisponible'}</span>
            <button className="button secondary" onClick={updateBanlist} disabled={banBusy} aria-label="Actualiser la banlist"><RotateCcw size={14} className={banBusy?'spin':''}/>{banBusy?'Vérification…':'Actualiser la banlist'}</button>
            <small>⊘ interdite · 1 limitée · 2 semi-limitée. Main + Extra + Side cumulés. Indicateurs non imprimés ; absence de logo ≠ garantie de légalité du deck.</small>
            {banlist?.checkedAt && <small>Dernière vérification réussie : {new Date(banlist.checkedAt).toLocaleString('fr-FR')}. <a href={banlist.sourceUrl} target="_blank" rel="noreferrer">Source Konami</a></small>}
            {banlist?.nextEffectiveDate && <small>Prochaine liste annoncée : {banlist.nextEffectiveDate} (pas encore appliquée).</small>}
            {banlist?.error && <small role="alert">{banlist.error} {banlist.available?'Dernière liste enregistrée conservée.':'Aucun statut de restriction ne peut être confirmé.'}</small>}
          </div>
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
            </div>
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
            <DeckWelcome busy={busy} hydrated={hydrated} onSearch={startFirstSearch} onExample={example} />
          ) : view === "cards" ? (<>
            {!entries.length && <DeckWelcome compact busy={busy} hydrated={hydrated} onSearch={startFirstSearch} onExample={example} />}
            <DeckSections dropSection={dropSection} setDropSection={setDropSection} dragging={dragging} busy={busy} dropCard={dropCard} entries={entries} latestPicture={latestPicture} restrictionWarnings={restrictionWarnings} startDrag={startDrag} finishDrag={finishDrag} setEditor={setEditor} banlist={banlist} quantity={quantity} setEntries={setEntries} setRenderRevision={setRenderRevision} searchInput={searchInput} q={q} search={search} /></>
          ) : !pageCount ? <p className="fine">Toutes les cartes sont désactivées. Réactivez une carte dans l’onglet Cartes pour afficher les planches.</p> : (
            <SheetPreview page={page} pageCount={pageCount} setPage={setPage} settings={settings} previewPlan={previewPlan} latestPicture={latestPicture} />
          )}
        </section>
        <PrintPanel settings={settings} setSettings={setSettings} busy={busy} setPage={setPage} entries={entries} exportSelections={exportSelections} deckId={deckId} editExportSelection={editExportSelection} readyCount={readyCount} canExport={canExport} print={print} exportZip={exportZip} printUrl={printUrl} setDialog={setDialog} />
      </main>
      {busy && (
        <div className="busy-bar" role="status">
          <LoaderCircle className="spin" size={18} />
          {busy}
        </div>
      )}
      {message && (
        <div className="toast" role="status">
          <Check size={16} />
          {message}
        </div>
      )}
      {editor && (
        <ArtEditor
          entry={editor}
          onClose={() => setEditor(undefined)}
          onSave={(e) => {
            setEntries(entries.map((c) => (c.key === e.key ? e : c)));
            setEditor(undefined);
          }}
        />
      )}
      {readingCard&&<CardDetailsDialog card={readingCard} onClose={()=>setReadingCard(null)}/>}
      {selectionEditor && <ExportSelectionDialog selectionEditor={selectionEditor} setSelectionEditor={setSelectionEditor} setExportSelections={setExportSelections} />}
      {dialog === "library" && !selectionEditor && <LibraryDialog selectionEditor={selectionEditor} busy={busy} setDialog={setDialog} showTransfer={showTransfer} newDeck={newDeck} newDeckName={newDeckName} setNewDeckName={setNewDeckName} settings={settings} exportDeckIds={exportDeckIds} setExportDeckIds={setExportDeckIds} libraryDecks={libraryDecks} exportSelectedDecks={exportSelectedDecks} shareDecks={shareDecks} libraryError={libraryError} setLibraryError={setLibraryError} exportSelections={exportSelections} editExportSelection={editExportSelection} switchDeck={switchDeck} deckId={deckId} deckAction={deckAction} setDeckAction={setDeckAction} manageDeck={manageDeck} renameValue={renameValue} setRenameValue={setRenameValue} />}
      {dialog === 'transfer' && <TransferDialog busy={busy} setDialog={setDialog} importFile={importFile} transferUrl={transferUrl} setTransferUrl={setTransferUrl} setIncomingRemote={setIncomingRemote} setIncomingDecks={setIncomingDecks} inspectDeckLink={inspectDeckLink} incomingRemote={incomingRemote} missingLanguage={missingLanguage} setMissingLanguage={setMissingLanguage} incomingDecks={incomingDecks} includedSections={includedSections} setIncludedSections={setIncludedSections} transferError={transferError} confirmTransfer={confirmTransfer} />}
      {dialog === "import" && <ImportListDialog busy={busy} setDialog={setDialog} importText={importText} setImportText={setImportText} importErrors={importErrors} importList={importList} />}
      {dialog === "clear" && <ClearDialog count={count} onClose={() => setDialog(null)} onConfirm={() => { setEntries([]); setDialog(null); }} />}
      {dialog === "help" && <HelpDialog onClose={() => setDialog(null)} />}
      {dialog === "quit" && <QuitDialog busy={busy} onClose={() => setDialog(null)} onQuit={quit} />}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
