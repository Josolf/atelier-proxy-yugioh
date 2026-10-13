import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  Plus,
  Minus,
  X,
  Printer,
  Download,
  Layers3,
  LayoutGrid,
  FileText,
  ImagePlus,
  ChevronLeft,
  ChevronRight,
  Check,
  LoaderCircle,
  SlidersHorizontal,
  Trash2,
  FolderOpen,
  CircleHelp,
  ZoomIn,
  RotateCcw,
  ArrowUpRight,
} from "lucide-react";
import JSZip from "jszip";
import {
  frameLabel,
  normalize,
  parseDeckText,
  printPages,
  CARD_BACK_KEY,
  CARD_BACK_URL,
  expandDeck,
  MAX_DECK_SIZE,
  cardFields,
  cutMarks,
  CARD_CORNER_RADIUS_MM,
  edgeBleedPatches,
  trimCornerHints,
  stripCutLines,
  defaultCrop,
  normalizePrintSettings,
  bleedRect,
} from "./domain.mjs";
import {
  renderCard,
  renderKey,
  loadImage,
  loadCardBack,
  type Entry,
  type CardData,
  type Rendered,
} from "./render";
import { createPdf } from "./pdf.mjs";
import { createCombinedPdf } from "./multi-deck.mjs";
import {packDecks,unpackDecks,parseYdk,sectionOf,SECTIONS} from './deck-transfer.mjs';
import {chooseLanguage,hasOfficialFrench,languageBadge} from './card-language.mjs';
import {moveEntry,sectionTitle,entriesForSection,sectionCountLabel} from './deck-sections.mjs';
import {deckRestrictions} from './deck-restrictions.mjs';
import {selectedEntries,printableEntries} from './export-selection.mjs';
import {chooseTextSource,textSnapshot} from './card-language.mjs';
import {
  loadWorkspace,
  saveWorkspace,
  listDecks,
  createDeck,
  loadDeck,
  renameDeck,
  deleteDeck,
  importDecks,
} from "./storage";
import "./style.css";

type Settings = {
  gap: number;
  marks: boolean;
  stripLines: boolean;
  dpi: number;
  bleed: number;
  bleedStyle: "edge" | "black";
  trimHints: boolean;
  duplex: boolean;
  flip: "long" | "short";
};
type Picture = { signature: string; result?: Rendered; error?: string };
type CatalogStatus = {
  state: string;
  total: number;
  french: number;
  updatedAt: string | null;
  warnings: string[];
  error: string;
};
const searchable = (value: string) =>
  value.trim().length >= 2 || /^\d$/.test(value.trim());
const defaults: Settings = normalizePrintSettings();
const sampleIds = [
  14558127, 89631139, 83764719, 44095762, 16178681, 84013237, 44508094,
  23995346, 38342335,
];
async function api(query: string, signal?: AbortSignal) {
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
function fileName(name: string) {
  return (
    name
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
      .slice(0, 80) || "mon-deck"
  );
}
function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function validateWorkspace(value: any) {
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
    settings: normalizePrintSettings(s),
  };
}
function Dialog({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className={wide ? "dialog wide" : "dialog"}
      ref={ref}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon-button" aria-label="Fermer" onClick={onClose}>
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function SearchCardDetails({card,onClose}:{card:CardData;onClose:()=>void}) {
  let fields:any;
  try{fields=cardFields(card.translationError?chooseLanguage(card,'en'):card);}catch{/* Reading must remain possible even when printing is unavailable. */}
  const c=card as any;
  const monster=!['spell','trap'].includes(c.frameType?.split('_')[0]);
  const stat=(value:any)=>value==null||value<0?'?':value;
  return <Dialog title={card.name} wide onClose={onClose}>
    <div className="dialog-content search-card-details">
      <img src={`/api/images/${card.card_images[0]?.id}`} alt={`Illustration de ${card.name}`}/>
      <div>
        {card.name_en&&card.name_en!==card.name&&<p className="result-alias">{card.name_en}</p>}
        <p>{frameLabel(card)}{fields?.typeAbility?.length?` · ${fields.typeAbility.join(' / ')}`:''}</p>
        <div className="reading-stats">
          {monster&&<><span>Attribut : {c.attribute||'—'}</span>
            {c.linkval!=null?<span>Lien : {c.linkval}</span>:<span>{c.frameType?.startsWith('xyz')?'Rang':'Niveau'} : {c.level??'—'}</span>}
            <span>ATK / {stat(c.atk)}{c.linkval==null?` · DEF / ${stat(c.def)}`:''}</span>
          </>}
          {c.scale!=null&&<span>Échelle Pendule : {c.scale}</span>}
          {!!c.linkmarkers?.length&&<span>Flèches : {c.linkmarkers.map((m:string)=>({'Top':'↑','Bottom':'↓','Left':'←','Right':'→','Top-Left':'↖','Top-Right':'↗','Bottom-Left':'↙','Bottom-Right':'↘'}[m]||m)).join(' ')}</span>}
        </div>
        {(card.translationError||card.translationNotice)&&<p className="catalog-warning">{card.translationError?'Texte original anglais : traduction française indisponible.':card.translationNotice}</p>}
        {fields?.pendulumEffect&&<><h3>Effet Pendule</h3><p className="reading-effect">{fields.pendulumEffect}</p></>}
        <h3>{fields?.pendulumEffect?'Effet de monstre':'Texte de la carte'}</h3>
        <p className="reading-effect">{fields?.effect||card.desc||'Texte indisponible.'}</p>
        <small className="result-alias">{card.textSource?`Source : ${card.textSource} · `:''}N° {String(card.id).padStart(8,'0')}</small>
      </div>
    </div>
    <footer><button className="button secondary" onClick={onClose}>Fermer</button></footer>
  </Dialog>;
}
function Quantity({
  value,
  onChange,
  name,
  disabled = false,
}: {
  value: number;
  onChange: (n: number) => void;
  name: string;
  disabled?: boolean;
}) {
  return (
    <div className="quantity">
      <button
        disabled={disabled || value <= 1}
        onClick={() => onChange(value - 1)}
        aria-label={`Retirer un exemplaire de ${name}`}
      >
        <Minus size={13} />
      </button>
      <input
        aria-label={`Quantité de ${name}`}
        type="number"
        min={1}
        max={99}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isInteger(n) && n >= 1 && n <= 99) onChange(n);
        }}
      />
      <button
        disabled={disabled || value >= 99}
        onClick={() => onChange(value + 1)}
        aria-label={`Ajouter un exemplaire de ${name}`}
      >
        <Plus size={13} />
      </button>
    </div>
  );
}
function ArtEditor({
  entry,
  onSave,
  onClose,
}: {
  entry: Entry;
  onSave: (e: Entry) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(entry);
  const [preview, setPreview] = useState<Rendered>();
  const [error, setError] = useState("");
  const [working, setWorking] = useState(true);
  const [languageWorking,setLanguageWorking] = useState(false);
  const [textSources,setTextSources]=useState<any[]>([]);
  const [sourceLoading,setSourceLoading]=useState(true);
  const [sourceError,setSourceError]=useState('');
  const [preferredSource,setPreferredSource]=useState('');
  const [sourceChoice,setSourceChoice]=useState('saved');
  useEffect(()=>{
    const controller=new AbortController();
    fetch(`/api/text-sources/${entry.card.id}`,{signal:controller.signal}).then(async response=>{
      const value=await response.json();if(!response.ok)throw Error(value.error||'Sources indisponibles.');
      setTextSources(value.sources);setPreferredSource(value.preferred);
    }).catch(e=>{if(e.name!=='AbortError')setSourceError(e.message);}).finally(()=>{if(!controller.signal.aborted)setSourceLoading(false);});
    return ()=>controller.abort();
  },[entry.card.id]);
  function changeSource(choice:string) {
    setSourceChoice(choice);setError('');
    const source=choice==='saved'?{key:entry.card.textSource,...textSnapshot(entry.card)}:textSources.find(s=>s.key===(choice==='auto'?preferredSource:choice));
    try{setDraft(d=>({...d,card:chooseTextSource(d.card,source,choice==='saved'?(entry.card.textChoice||'auto'):choice)}));}catch(e:any){setError(e.message);}
  }
  async function changeLanguage(choice:string) {
    setLanguageWorking(true);setError('');
    try {
      let card=draft.card;
      if(!card.englishText){
        const result=await api(`ids=${card.id}`);
        const fresh=result.data.find(c=>c.id===card.id);
        if(!fresh)throw Error('Carte introuvable dans le catalogue.');
        card={...card,englishText:fresh.englishText};
      }
      const chosen=chooseLanguage(card,choice);
      setDraft(d=>({...d,card:{...chosen,textChoice:chosen.textSource}}));
      setSourceChoice(chosen.textSource);
    }catch(e:any){setError(e.message);}finally{setLanguageWorking(false);}
  }
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    setWorking(true);
    setError("");
    const timer = setTimeout(
      () =>
        renderCard(draft).then(
          (r) => {
            if (active) {
              setPreview(r);
              setWorking(false);
            }
          },
          (e) => {
            if (active) {
              setError(e.message);
              setWorking(false);
            }
          },
        ),
      200,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [draft]);
  const crop = draft.crop || defaultCrop(draft);
  async function importArt(f?: File) {
    if (!f) return;
    try {
      if (
        !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
        f.size > 10 * 1024 * 1024
      )
        throw new Error(
          "Choisissez une image PNG, JPEG ou WebP de moins de 10 Mo.",
        );
      const data = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = reject;
        r.readAsDataURL(f);
      });
      const img = await loadImage(data);
      if (img.naturalWidth > 16000 || img.naturalHeight > 16000)
        throw new Error("Image trop grande (16 000 pixels maximum par côté).");
      setDraft({ ...draft, customArt: data, crop: { zoom: 1, x: 50, y: 50 } });
    } catch (e: any) {
      setError(e.message);
    }
  }
  return (
    <Dialog title="Illustration et détails" wide onClose={onClose}>
      <div className="editor-body">
        <div className="editor-preview">
          {preview && <img src={preview.url} alt={draft.card.name} />}
          <div className="render-state">
            {working ? (
              <>
                <LoaderCircle className="spin" size={14} /> Composition en cours
              </>
            ) : preview ? (
              `${preview.width} × ${preview.height} px`
            ) : (
              "Rendu indisponible"
            )}
          </div>
        </div>
        <div className="editor-options">
          <h3>{draft.card.name}</h3>
          <h4 className="editor-group-title">Deck et impression</h4>
          <label className="field-title"><span>Section du deck <OptionHelp name="Section du deck">Déplace tous les exemplaires de cette ligne. Vous pouvez aussi glisser la carte entre les catégories dans la liste.</OptionHelp></span>
            <select aria-label="Section du deck" value={sectionOf(draft)} onChange={e=>setDraft({...draft,section:e.target.value as 'main'|'extra'|'side'})}>
              <option value="main">Main Deck</option><option value="extra">Extra Deck</option><option value="side">Side Deck</option>
            </select>
          </label>
          <label className="print-enabled"><input type="checkbox" aria-label={`Inclure ${draft.card.name} dans l’impression`} checked={!draft.disabled} onChange={event=>{const disabled=!event.target.checked;setDraft(d=>({...d,disabled}));}}/>Inclure dans les PDF et l’impression <OptionHelp name="Activation de la carte">Décochée, la carte reste visible dans le deck et les fichiers de partage. Son état désactivé est conservé à l’import.</OptionHelp></label>
          <h4 className="editor-group-title">Textes</h4>
          <label className="field-title"><span>Origine des textes <OptionHelp name="Origine des textes">Automatique : Konami, YGOPRODeck FR, Yugipedia, communauté, puis traduction de secours. Un choix précis est conservé lors des actualisations.</OptionHelp></span>
            <select aria-label="Origine des textes" value={sourceChoice} disabled={sourceLoading||languageWorking} onChange={e=>changeSource(e.target.value)}>
              <option value="saved">Texte enregistré · {entry.card.textSource||'source inconnue'}</option>
              {!!textSources.length && <option value="auto">Automatique · {preferredSource}</option>}
              {textSources.map(s=><option key={s.key} value={s.key}>{s.key}{s.translationNotice?' · traduction de secours':''}</option>)}
            </select>
            {sourceLoading && <small role="status">Recherche des sources…</small>}
          </label>
          {sourceError && <p role="alert">{sourceError} Le texte enregistré reste disponible.</p>}
          {draft.card.textSourceUrl && /^https:\/\//.test(draft.card.textSourceUrl) && <a href={draft.card.textSourceUrl} target="_blank" rel="noreferrer">Consulter la source : {draft.card.textSource}</a>}
          {draft.card.translationNotice && <span className="editor-source-note" role="note">FR provisoire <OptionHelp name="Traduction provisoire">{draft.card.translationNotice}</OptionHelp></span>}
          {!hasOfficialFrench(draft.card) && <label className="field-title"><span>Langue de cette carte <OptionHelp name="Langue de cette carte">FR* : texte provisoire ou communautaire. FR · Y : texte publié sur Yugipedia. EN : original anglais.</OptionHelp></span>
            <select aria-label="Langue de cette carte" disabled={languageWorking} value={draft.card.languageChoice==='en'?'en':'fr'} onChange={e=>changeLanguage(e.target.value)}>
              <option value="fr" disabled={draft.card.language==='en'&&!draft.card.frenchText}>Français disponible</option>
              <option value="en">Anglais original</option>
            </select>

          </label>}
          <h4 className="editor-group-title">Illustration</h4>
          <label className="field-title">
            <span>Qualité de l’illustration <OptionHelp name="Qualité de l’illustration">Le mode automatique recherche une image plus détaillée au même cadrage. Une image personnelle conserve sa propre résolution.</OptionHelp></span>
            <select value={draft.artSource || 'auto'} disabled={!!draft.customArt} onChange={e=>setDraft({...draft,artSource:e.target.value as 'auto'|'original'})}>
              <option value="auto">Automatique · meilleure résolution compatible</option>
              <option value="original">Conserver YGOPRODeck</option>
            </select>
          </label>
          <div className="art-options">
            {entry.card.card_images.map((a, i) => (
              <button
                key={a.id}
                aria-label={`Illustration ${i + 1}`}
                aria-pressed={!draft.customArt && draft.artId === a.id}
                onClick={() =>
                  setDraft({
                    ...draft,
                    artId: a.id,
                    customArt: undefined,
                    crop: undefined,
                  })
                }
              >
                <img
                  src={`/api/images/${a.id}`}
                  alt={`Illustration ${i + 1}`}
                  loading="lazy"
                />
                <span>{i + 1}</span>
                {!draft.customArt && draft.artId === a.id && (
                  <Check size={15} />
                )}
              </button>
            ))}
          </div>
          <button
            className="button secondary"
            onClick={() => file.current?.click()}
          >
            <ImagePlus size={16} />
            Importer mon illustration
          </button>
          <input
            ref={file}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => importArt(e.target.files?.[0])}
          />
          <div className="crop-controls">
            {[
              ["zoom", "Zoom", 1, 3, 0.05],
              ["x", "Position horizontale", 0, 100, 1],
              ["y", "Position verticale", 0, 100, 1],
            ].map(([key, label, min, max, step]) => (
              <label key={key}>
                <span>{label}</span>
                <input
                  type="range"
                  aria-label={String(label)}
                  min={min}
                  max={max}
                  step={step}
                  value={crop[key]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      crop: { ...crop, [key]: Number(e.target.value) },
                    })
                  }
                />
              </label>
            ))}
            <button
              className="text-button"
              onClick={() => setDraft({ ...draft, crop: undefined })}
            >
              <RotateCcw size={13} />
              Réinitialiser le cadrage
            </button>
          </div>
          {preview && (
            <p className="editor-source-note">{preview.artWidth} × {preview.artHeight} px <OptionHelp name="Détails de l’image">{preview.artSource}. {preview.artNote} La netteté dépend du fichier d’origine.</OptionHelp></p>
          )}
          <details>
            <summary>Caractéristiques et texte</summary>
            <dl className="stats">
              {[
                ["Niveau / Rang", entry.card.level],
                ["ATK", entry.card.atk],
                ["DEF", entry.card.def],
                ["Échelle Pendule", entry.card.scale],
                ["Lien", entry.card.linkval],
              ]
                .filter(([, v]) => v != null)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{Number(v) < 0 ? "?" : v}</dd>
                  </div>
                ))}
            </dl>
            {entry.card.linkmarkers && (
              <p className="fine">
                Flèches : {entry.card.linkmarkers.join(", ")}
              </p>
            )}
            <p className="effect-copy">{draft.card.desc}</p>
          </details>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
      </div>
      <footer>
        <button className="button secondary" onClick={onClose}>
          Annuler
        </button>
        <button
          className="button primary"
          disabled={working || languageWorking || !!error}
          onClick={() => {if(!languageWorking)onSave(draft);}}
        >
          <Check size={16} />
          Appliquer
        </button>
      </footer>
    </Dialog>
  );
}

function BorderBleed({ rect, url, bleed, rotation, id }: any) {
  if (!url) return null;
  return (
    <g>
      <defs>
        <image
          id={id}
          href={url}
          width="1"
          height="1"
          preserveAspectRatio="none"
          transform={rotation ? "rotate(180 .5 .5)" : undefined}
        />
      </defs>
      {edgeBleedPatches(rect, bleed, rotation).map(
        ({ rect: d, source: s }, i) => (
          <svg
            key={i}
            {...d}
            viewBox={`${s.x} ${s.y} ${s.width} ${s.height}`}
            preserveAspectRatio="none"
            overflow="hidden"
          >
            <use href={`#${id}`} />
          </svg>
        ),
      )}
    </g>
  );
}

function OptionHelp({name,children}:{name:string;children:React.ReactNode}) {
  const [open,setOpen]=useState(false);
  const anchor=useRef<HTMLButtonElement>(null);
  const [position,setPosition]=useState({left:12,top:12});
  function show(){const rect=anchor.current?.getBoundingClientRect();if(rect)setPosition({left:Math.max(12,Math.min(innerWidth-242,rect.right-230)),top:Math.max(12,Math.min(innerHeight-250,rect.bottom))});setOpen(true);}
  const id=React.useId();
  return <span className="option-help" onMouseEnter={show} onMouseLeave={()=>setOpen(false)}>
    <button ref={anchor} type="button" aria-label={`Aide : ${name}`} aria-expanded={open} aria-describedby={open?id:undefined}
      onFocus={show} onBlur={()=>setOpen(false)}
      onClick={e=>{e.preventDefault();e.stopPropagation();show();}}
      onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);}}}>
      <CircleHelp size={14}/>
    </button>
    {open && <span id={id} role="tooltip" className="option-tooltip" style={position}>{children}</span>}
  </span>;
}

function BanBadge({card,list}:{card:CardData,list:any}) {
  if(!list?.available)return null;
  if(!card.konami_id)return <span className="ban-badge unknown" title="Statut TCG non vérifié : identifiant Konami absent" aria-label="Statut TCG non vérifié">?</span>;
  const status=list.byKonami?.[card.konami_id];
  if(status==null)return null;
  const label=['Interdite','Limitée à 1','Semi-limitée à 2'][status];
  return <span className={`ban-badge ban-${status}`} role="img" aria-label={`${label} · TCG Advanced`} title={`${label} · TCG Advanced · liste du ${list.effectiveDate}${list.stale?' · dernière liste enregistrée, vérification nécessaire':''}`}>{status===0?'⊘':status}</span>;
}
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
      "import" | "help" | "clear" | "library" | "transfer" | null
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
        .then((info) => setCatalogInfo(info))
        .catch((e) => {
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
    const timer = setInterval(update, 60000);
    window.addEventListener("focus", update);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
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
        </div>
      </header>
      <main className="workspace">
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
            <div className="empty-deck">
              <div className="empty-sheet" aria-hidden="true">
                {Array.from({ length: 9 }, (_, i) => (
                  <span key={i}>{i === 4 ? <Plus size={27} /> : null}</span>
                ))}
              </div>
              <h1>Du deck à la table de jeu.</h1>
              <p>
                Choisissez vos cartes, ajustez les illustrations,
                <br />
                puis imprimez vos proxies à taille réelle.
              </p>
              <button
                className="button primary"
                disabled={!!busy || !hydrated}
                onClick={() => {
                  searchInput.current?.focus();
                  search("Floraison de Cendres");
                }}
              >
                <Search size={16} />
                Rechercher ma première carte
              </button>
              <button
                className="text-button sample-button"
                disabled={!!busy || !hydrated}
                onClick={example}
              >
                Essayer avec un deck découverte
              </button>
              <div className="empty-specs">
                <span>
                  59 × 86 mm<small>Taille réelle</small>
                </span>
                <span>
                  9 cartes<small>Par feuille A4</small>
                </span>
                <span>
                  350 ppp<small>Rendu natif</small>
                </span>
              </div>
            </div>
          ) : view === "cards" ? (
            <div className="deck-sections">
              <p className="section-help">Glisser-déposer entre les sections <OptionHelp name="Déplacer les cartes">Glissez une carte depuis la recherche ou entre les sections. Tous ses exemplaires suivent. Au clavier ou sur mobile, cliquez sur la carte et changez « Section du deck ».</OptionHelp></p>
              {SECTIONS.map(section=><section key={section} aria-label={sectionTitle(section)} className={`deck-section ${dropSection===section?'drop-active':''}`} onDragOver={e=>{if(dragging.current&&!busy){e.preventDefault();e.dataTransfer.dropEffect=dragging.current.kind==='entry'?'move':'copy';setDropSection(section);}}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setDropSection(null);}} onDrop={e=>dropCard(e,section)}>
              <header className="deck-section-heading"><h2>{sectionTitle(section)}</h2><span>{sectionCountLabel(entries,section)}</span></header>
              <div className="cards-grid">
              {entriesForSection(entries,section).map((entry:Entry) => {
                const p = latestPicture(entry);
                const restriction=restrictionWarnings.get(entry.key);
                return (
                  <article className={`deck-card ${entry.disabled?'card-disabled':''} ${restriction?'card-restricted':''}`} key={entry.key} draggable={!busy} onDragStart={e=>startDrag(e,{kind:'entry',key:entry.key})} onDragEnd={finishDrag}>
                    <button
                      className="card-visual"
                      aria-label={`Modifier l’illustration de ${entry.card.name}`}
                      disabled={!!busy}
                      onClick={() => setEditor(entry)}
                    >
                      {p?.result ? (
                        <img src={p.result.url} alt={entry.card.name} draggable={false}/>
                      ) : (
                        <div className="card-placeholder">
                          {p?.error ? (
                            <>
                              <CircleHelp size={24} />
                              <span>Rendu à vérifier</span>
                            </>
                          ) : (
                            <>
                              <LoaderCircle className="spin" size={24} />
                              <span>Composition…</span>
                            </>
                          )}
                        </div>
                      )}
                      <span className="edit-overlay">
                        <ZoomIn size={15} />
                        Illustration et détails
                      </span>
                    </button>
                    <div className="card-caption">
                      <h3 title={entry.card.name}>{entry.card.name}</h3>
                      <div className="card-status-row">
                      {entry.disabled && <small title="Carte désactivée : exclue des PDF et de l’impression">Hors PDF</small>}
                      <BanBadge card={entry.card} list={banlist}/>
                      {restriction && <span className="restriction-warning" role="note" title={restriction.title} aria-label={restriction.title}>{restriction.label}</span>}
                      {languageBadge(entry.card) && <span className="language-tag" role="note" title={languageBadge(entry.card)!.title} aria-label={languageBadge(entry.card)!.title}>{languageBadge(entry.card)!.label}</span>}
                      {entry.card.translationNotice && <small title={entry.card.translationNotice}>Traduction FR provisoire · non officielle</small>}
                      </div>
                      <div>
                        <Quantity
                          value={entry.quantity}
                          onChange={(n) => quantity(entry.key, n)}
                          name={entry.card.name}
                          disabled={!!busy}
                        />
                        <button
                          className="icon-button remove"
                          aria-label={`Supprimer ${entry.card.name}`}
                          disabled={!!busy}
                          onClick={() =>
                            setEntries(
                              entries.filter((e) => e.key !== entry.key),
                            )
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    {p?.error && (
                      <div className="card-error">
                        <p>{p.error}</p>
                        <button
                          className="text-button"
                          onClick={() => setRenderRevision((n) => n + 1)}
                        >
                          Réessayer
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
              <button
                className="add-card-tile"
                disabled={!!busy}
                onClick={() => {
                  searchInput.current?.focus();
                  if (!q) search("dragon");
                }}
              >
                <Plus size={27} />
                <span>Ajouter ou déposer une carte</span>
              </button>
              </div>
              </section>)}
            </div>
          ) : !pageCount ? <p className="fine">Toutes les cartes sont désactivées. Réactivez une carte dans l’onglet Cartes pour afficher les planches.</p> : (
            <div className="pages-preview">
              <div className="page-navigation">
                <span>
                  Page {page + 1} sur {pageCount}
                  {settings.duplex && previewPlan
                    ? ` · Feuille ${previewPlan.sheet + 1} · ${previewPlan.side === "back" ? "Verso" : "Recto"}`
                    : ""}
                </span>
                <div>
                  <button
                    className="icon-button"
                    aria-label="Planche précédente"
                    disabled={!page}
                    onClick={() => setPage(page - 1)}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Planche suivante"
                    disabled={page >= pageCount - 1}
                    onClick={() => setPage(page + 1)}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
              <div className="paper">
                {settings.bleed > 0 && (
                  <svg
                    className="paper-bleed"
                    viewBox="0 0 210 297"
                    aria-hidden="true"
                  >
                    {previewPlan?.items.map(({ rect, entry }, i) =>
                      settings.bleedStyle === "edge" ? (
                        <BorderBleed
                          key={i}
                          rect={rect}
                          bleed={settings.bleed}
                          rotation={previewPlan.rotation}
                          id={`preview-bleed-${i}`}
                          url={
                            previewPlan.side === "back"
                              ? CARD_BACK_URL
                              : latestPicture(entry)?.result?.url
                          }
                        />
                      ) : (
                        <rect
                          key={i}
                          {...bleedRect(rect, settings.bleed)}
                          fill="#000"
                        />
                      ),
                    )}
                  </svg>
                )}
                <svg className="paper-images" viewBox="0 0 210 297">
                  {previewPlan?.items.map(({ entry, rect: r }, i) => {
                    const p = latestPicture(entry);
                    const url =
                      previewPlan.side === "back"
                        ? CARD_BACK_URL
                        : p?.result?.url;
                    return (
                      <g className="paper-card" key={`${entry.key}-${i}`}>
                        <defs>
                          <clipPath id={`trim-preview-${i}`}>
                            <rect {...r} rx={CARD_CORNER_RADIUS_MM} />
                          </clipPath>
                        </defs>
                        {url ? (
                          <image
                            {...r}
                            href={url}
                            role="img"
                            aria-label={
                              previewPlan.side === "back"
                                ? "Dos Yu-Gi-Oh! TCG"
                                : entry.card.name
                            }
                            preserveAspectRatio="none"
                            transform={
                              previewPlan.rotation
                                ? `rotate(180 ${r.x + r.width / 2} ${r.y + r.height / 2})`
                                : undefined
                            }
                            clipPath={
                              settings.bleed
                                ? undefined
                                : `url(#trim-preview-${i})`
                            }
                          />
                        ) : (
                          <rect
                            {...r}
                            rx={CARD_CORNER_RADIUS_MM}
                            fill="#eef3f8"
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>
                {settings.marks && (
                  <svg
                    className="paper-cut-marks"
                    viewBox="0 0 210 297"
                    aria-hidden="true"
                  >
                    {previewPlan?.items
                      .flatMap(({ rect }) => cutMarks(rect, settings.bleed))
                      .map(([x1, y1, x2, y2], i) => (
                        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
                      ))}
                  </svg>
                )}
                {settings.stripLines && (
                  <svg
                    className="paper-cut-marks paper-strip-lines"
                    viewBox="0 0 210 297"
                    aria-hidden="true"
                    style={{ strokeWidth: 0.15 }}
                  >
                    {stripCutLines(previewPlan, settings).map(
                      ([x1, y1, x2, y2], i) => (
                        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
                      ),
                    )}
                  </svg>
                )}
                {settings.trimHints && (
                  <svg
                    className="paper-cut-marks trim-hints"
                    viewBox="0 0 210 297"
                    aria-hidden="true"
                    style={{ stroke: "#a6a6a6", strokeWidth: 0.08 }}
                  >
                    {previewPlan?.items
                      .flatMap(({ rect }) => trimCornerHints(rect))
                      .map(([x1, y1, x2, y2], i) => (
                        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
                      ))}
                  </svg>
                )}
                <span className="paper-footer">
                  Atelier Proxy · Test personnel · {page + 1}/{pageCount}
                </span>
                <div className="paper-ruler">50 mm</div>
              </div>
              <p className="fine center">
                L’aperçu s’adapte à l’écran. Les cartes du PDF mesurent toujours
                59 × 86 mm après découpe. Le fond perdu se trouve à l’extérieur
                de ce format : ne découpez pas sur son bord extérieur.
              </p>
            </div>
          )}
        </section>
        <aside className="print-panel">
          <div className="panel-heading">
            <h2>Prêt à imprimer</h2>
            <Printer size={19} />
          </div>
          <p className="print-format">A4 · 9 cartes · 59 × 86 mm <OptionHelp name="Format d’impression">Grille de 3 × 3 cartes sur A4 (210 × 297 mm). Le format final reste 59 × 86 mm, sans compter le fond perdu. Imprimez à 100 %, sans ajustement à la page.</OptionHelp></p>
          <div className="settings">
            <label>
              <span>Espacement entre les cartes <OptionHelp name="Espacement entre les cartes">Distance entre les formats finis. Le minimum est adapté au fond perdu pour éviter les chevauchements et garder les repères à l’extérieur.</OptionHelp></span>
              <select
                value={settings.gap}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({ ...settings, gap: Number(e.target.value) })
                }
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option
                    key={n}
                    value={n}
                    disabled={n < 2 * settings.bleed + 1}
                  >
                    {n} mm{n === 3 ? " · conseillé" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Fond perdu par côté <OptionHelp name="Fond perdu par côté">Ajout extérieur uniquement : carte inchangée à 59 × 86 mm. Espacement minimal adapté pour garder les repères hors du fond perdu.</OptionHelp></span>
              <select
                value={settings.bleed}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings(
                    normalizePrintSettings({
                      ...settings,
                      bleed: Number(e.target.value),
                    }),
                  )
                }
              >
                <option value={0}>Désactivé</option>
                <option value={0.5}>0,5 mm · léger</option>
                <option value={1}>1 mm · conseillé</option>
              </select>
              
            </label>
            <label>
              <span>Aspect du fond perdu <OptionHelp name="Aspect du fond perdu">Prolonge les couleurs des bordures dans la marge de découpe, ou utilise du noir uni. Ne modifie pas les dimensions de la carte.</OptionHelp></span>
              <select
                value={settings.bleedStyle}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    bleedStyle: e.target.value as Settings["bleedStyle"],
                  })
                }
              >
                <option value="edge">
                  Prolongement des bordures · conseillé
                </option>
                <option value="black">Noir uni</option>
              </select>
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={settings.trimHints}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({ ...settings, trimHints: e.target.checked })
                }
              />
              <span>Micro-repères de centrage 59 × 86 mm <OptionHelp name="Micro-repères de centrage 59 × 86 mm">Les petits L gris indiquent les coins exacts du format final. Centrez la matrice dessus, pas sur le bord du fond perdu. Ils disparaissent dans les chutes des coins arrondis. L’aperçu utilise R1 (rayon 1 mm), à comparer à votre matrice. Avec fond perdu, les coins restent encrés pour la découpe.</OptionHelp></span>
            </label>
            
            <label>
              <span>Résolution de composition <OptionHelp name="Résolution de composition">À 1 200 ppp, le rendu est plus lent et les fichiers volumineux. Les textes sont recomposés ; la précision des images et du dos reste limitée à leur source. PDF RVB, pas un fichier CMJN / PDF/X certifié : vérifiez les exigences de l’imprimeur.</OptionHelp></span>
              <select
                value={settings.dpi}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({ ...settings, dpi: Number(e.target.value) })
                }
              >
                <option value={350}>350 ppp · native</option>
                <option value={600}>600 ppp · texte plus fin</option>
                <option value={1200}>1 200 ppp · haute définition</option>
              </select>
              
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={settings.duplex}
                disabled={!!busy}
                onChange={(e) => {
                  setSettings({ ...settings, duplex: e.target.checked });
                  setPage(0);
                }}
              />
              <span>Ajouter les dos Yu-Gi-Oh! (recto-verso) <OptionHelp name="Ajouter les dos Yu-Gi-Oh! (recto-verso)">Ajoute les versos avec le même fond perdu. Papier compatible recto-verso requis. Laissez cette option désactivée pour coller un recto sur une ancienne carte.</OptionHelp></span>
            </label>
            {settings.duplex && (
              <label>
                <span>Retournement recto-verso <OptionHelp name="Retournement recto-verso">Réglez aussi l’imprimante sur les bords {settings.flip === "short" ? "courts" : "longs"}. Pages alternées recto / verso. Sur bords courts, les dos sont volontairement tournés de 180°. Testez une feuille par transparence avant la série.</OptionHelp></span>
                <select
                  value={settings.flip}
                  disabled={!!busy}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      flip: e.target.value as Settings["flip"],
                    })
                  }
                >
                  <option value="long">Bords longs · conseillé</option>
                  <option value="short">Bords courts</option>
                </select>
                
              </label>
            )}
            <label className="checkbox">
              <input
                type="checkbox"
                checked={settings.marks}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({ ...settings, marks: e.target.checked })
                }
              />
              <span>Repères de découpe <OptionHelp name="Repères de découpe">Ajoute des traits de coupe à l’extérieur du fond perdu, sans changer les dimensions finales des cartes.</OptionHelp></span>
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={settings.stripLines}
                disabled={!!busy}
                onChange={(e) =>
                  setSettings({ ...settings, stripLines: e.target.checked })
                }
              />
              <span>Lignes horizontales pour massicot <OptionHelp name="Lignes horizontales pour massicot">Coupez sur les traits pour obtenir des bandes de {86 + settings.gap} mm de haut, puis utilisez votre découpeuse à cartes. Les traits préservent le fond perdu. Vérifiez que cette hauteur convient à l’entrée de votre découpeuse.</OptionHelp></span>
            </label>
            
          </div>
          <button className="button secondary export-button" disabled={!!busy||!entries.length} onClick={()=>editExportSelection()}>Choisir les cartes à exporter</button>
          <p className="export-caption" role="status">{printableEntries(selectedEntries(entries,exportSelections[deckId])).reduce((n,e)=>n+e.quantity,0)} exemplaires imprimables · {selectedEntries(entries,exportSelections[deckId]).reduce((n,e)=>n+e.quantity,0)} inclus dans les données partagées. Les cartes désactivées sont exclues des PDF.</p>
          <div className="export-status">
            {entries.length ? (
              <>
                <span
                  className={
                    readyCount === entries.length
                      ? "status-dot ready"
                      : "status-dot"
                  }
                />
                {readyCount === entries.length
                  ? "Toutes les cartes sont composées"
                  : `Composition : ${readyCount}/${entries.length} cartes`}
              </>
            ) : (
              <span>Ajoutez des cartes pour commencer.</span>
            )}
          </div>
          <button
            className="button primary export-button"
            disabled={!canExport}
            onClick={print}
          >
            <Printer size={17} />
            Imprimer les planches
          </button>
          <button
            className="button secondary export-button"
            disabled={!!busy||!selectedEntries(entries,exportSelections[deckId]).length}
            onClick={exportZip}
          >
            <Download size={17} />
            Enregistrer le ZIP…
          </button>
          <p className="export-caption">
            Un PDF complet + les planches séparées.
            <br />
            Choix du dossier dans les navigateurs compatibles.
          </p>
          {printUrl && (
            <div className="print-fallback">
              <a href={printUrl} target="_blank" rel="noreferrer">
                Rouvrir la planche d’impression
              </a>
              <p>
                Les paramètres s’ouvrent dans Chrome/Edge, hors de l’aperçu
                intégré. Le lien reste disponible une heure.
              </p>
            </div>
          )}
          <div className="print-tip">
            <SlidersHorizontal size={17} />
            <div>
              <strong>Imprimez à 100 %</strong>
              <p>
                Choisissez « Taille réelle » et désactivez l’ajustement à la
                page.
              </p>
              <button className="text-button" onClick={() => setDialog("help")}>
                Voir le guide
              </button>
            </div>
          </div>
          <p className="personal-note">
            Proxies pour vos tests personnels.
            <br />
            Rendu{" "}
            <a
              href="https://github.com/lauqerm/ygocarder"
              target="_blank"
              rel="noreferrer"
            >
              YGO Carder
            </a>{" "}
            et ses créateurs de modèles.
          </p>
        </aside>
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
      {readingCard&&<SearchCardDetails card={readingCard} onClose={()=>setReadingCard(null)}/>}
      {selectionEditor && <Dialog title={`Cartes à exporter · ${selectionEditor.name}`} wide onClose={()=>setSelectionEditor(null)}>
        <div className="dialog-content export-selection">
          <p>Choisissez les cartes et le nombre d’exemplaires à réimprimer ou partager. Le deck complet est conservé. Cette sélection reste active pendant la session, pour toutes les méthodes d’export.</p>
          <div className="selection-actions"><button className="button secondary" onClick={()=>setSelectionEditor((d:any)=>({...d,quantities:Object.fromEntries(d.entries.map((e:Entry)=>[e.key,e.quantity]))}))}>Tout sélectionner</button><button className="button secondary" onClick={()=>setSelectionEditor((d:any)=>({...d,quantities:{}}))}>Tout désélectionner</button></div>
          {SECTIONS.map(section=><section key={section} aria-label={`Export ${sectionTitle(section)}`}><h3>{sectionTitle(section)}</h3>{selectionEditor.entries.filter((e:Entry)=>sectionOf(e)===section).map((e:Entry)=><div className="export-choice" key={e.key}>
            <label><input type="checkbox" aria-label={`Exporter ${e.card.name} (${sectionTitle(section)})`} checked={!!selectionEditor.quantities[e.key]} onChange={event=>{const quantity=event.target.checked?e.quantity:0;setSelectionEditor((d:any)=>({...d,quantities:{...d.quantities,[e.key]:quantity}}));}}/><span>{e.card.name}<small>Illustration {e.artId} · {e.quantity} exemplaire(s) dans le deck{e.disabled?' · désactivée : partage uniquement, hors PDF':''}</small></span></label>
            <input type="number" aria-label={`Quantité à exporter de ${e.card.name} (${sectionTitle(section)})`} min={0} max={e.quantity} value={Math.min(selectionEditor.quantities[e.key]||0,e.quantity)} onChange={event=>{const quantity=Number(event.target.value);if(Number.isInteger(quantity)&&quantity>=0&&quantity<=e.quantity)setSelectionEditor((d:any)=>({...d,quantities:{...d.quantities,[e.key]:quantity}}));}}/>
          </div>)}</section>)}
          <p role="status">{selectedEntries(selectionEditor.entries,selectionEditor.quantities).reduce((n,e)=>n+e.quantity,0)} exemplaire(s) à exporter.</p>
        </div><footer><button className="button secondary" onClick={()=>{setExportSelections(s=>({...s,[selectionEditor.id]:null}));setSelectionEditor(null);}}>Revenir au deck entier</button><button className="button secondary" onClick={()=>setSelectionEditor(null)}>Annuler</button><button className="button primary" onClick={()=>{setExportSelections(s=>({...s,[selectionEditor.id]:selectionEditor.quantities}));setSelectionEditor(null);}}>Appliquer la sélection</button></footer>
      </Dialog>}
      {dialog === "library" && !selectionEditor && (
        <Dialog
          title="Mes decks"
          onClose={() => {
            if (!busy) setDialog(null);
          }}
          wide
        >
          <div className="library-body">
            <button className="button secondary" disabled={!!busy} onClick={showTransfer}><FolderOpen size={17}/>Importer un fichier ou un lien</button>
            <p className="muted">
              Vos decks sont enregistrés sur ce PC. Renommez ou supprimez-les
              ici ; les cartes et illustrations sont sauvegardées
              automatiquement.
            </p>
            <form
              className="library-create"
              onSubmit={(e) => {
                e.preventDefault();
                newDeck();
              }}
            >
              <label>
                Nom du nouveau deck
                <input
                  aria-label="Nom du nouveau deck"
                  maxLength={80}
                  value={newDeckName}
                  disabled={!!busy}
                  onChange={(e) => setNewDeckName(e.target.value)}
                />
              </label>
              <button
                className="button primary"
                disabled={!!busy}
                type="submit"
              >
                <Plus size={17} />
                Créer un deck
              </button>
              <button
                className="button secondary"
                type="button"
                disabled={!!busy}
                onClick={() => newDeck(true)}
              >
                Dupliquer le deck actuel
              </button>
            </form>
            <div className="library-list">
              <div className="multi-export">
                <strong>Exporter ou partager plusieurs decks</strong>
                <p>Cochez les decks dans l’ordre souhaité. Les pages sont complétées à la suite, sans page de séparation. Les réglages du deck ouvert s’appliquent à tout le PDF : {settings.dpi} ppp, fond perdu {settings.bleed} mm, {settings.duplex ? 'recto-verso' : 'recto seul'}.</p>
                {exportDeckIds.length > 0 && <ol>{exportDeckIds.map(id => <li key={id}>{libraryDecks.find(d => d.id === id)?.name}</li>)}</ol>}
                <button className="button primary" disabled={!!busy || !exportDeckIds.length} onClick={exportSelectedDecks}><Download size={17} />Exporter la sélection en PDF</button>
                <button className="button secondary" disabled={!!busy || !exportDeckIds.length} onClick={()=>shareDecks(exportDeckIds)}><Download size={17}/>Partager la sélection (fichier léger)</button>
                <p>Le partage conserve cartes, quantités, sections, illustrations choisies, recadrages et réglages. Les images personnelles sont incluses et peuvent augmenter son poids. Aucun PDF ni image standard n’est ajouté.</p>
                {busy && <p role="status">{busy}</p>}
              </div>
              {libraryError && <p role="alert">{libraryError}</p>}
              {libraryDecks.map((deck) => (
                <div className="library-item" key={deck.id}>
                  <button className="button secondary" disabled={!!busy} aria-label={`Choisir les cartes à exporter de ${deck.name}`} onClick={()=>editExportSelection(deck.id)}>{exportSelections[deck.id]!=null?'Sélection personnalisée · modifier':'Deck entier · choisir les cartes'}</button>
                  <label className="multi-deck-select">
                    <input type="checkbox" disabled={!!busy} checked={exportDeckIds.includes(deck.id)} onChange={e => setExportDeckIds(ids => e.target.checked ? [...ids, deck.id] : ids.filter(id => id !== deck.id))} />
                    Sélectionner ce deck{exportDeckIds.includes(deck.id) ? ` · position ${exportDeckIds.indexOf(deck.id) + 1}` : ''}
                  </label>
                  <button
                    className="library-deck"
                    key={deck.id}
                    disabled={!!busy}
                    onClick={() => switchDeck(deck.id)}
                    aria-label={`Ouvrir le deck ${deck.name}`}
                  >
                    <Layers3 size={26} />
                    <span>
                      <strong>{deck.name || "Sans titre"}</strong>
                      <small>
                        {deck.count} carte{deck.count !== 1 ? "s" : ""} ·
                        Modifié le{" "}
                        {new Date(deck.updatedAt).toLocaleString("fr-FR")}
                      </small>
                    </span>
                    {deck.id === deckId ? (
                      <span className="language-tag">Ouvert</span>
                    ) : (
                      <ChevronRight size={18} />
                    )}
                  </button>
                  {deckAction?.id === deck.id ? (
                    <form
                      className="library-actions"
                      onSubmit={(e) => {
                        e.preventDefault();
                        manageDeck(deck);
                      }}
                    >
                      {deckAction.kind === "rename" ? (
                        <label>
                          Nouveau nom
                          <input
                            autoFocus
                            aria-label="Nouveau nom du deck"
                            maxLength={80}
                            required
                            value={renameValue}
                            disabled={!!busy}
                            onChange={(e) => setRenameValue(e.target.value)}
                          />
                        </label>
                      ) : (
                        <p>
                          Supprimer définitivement « {deck.name} » et ses cartes
                          ?
                          {libraryDecks.length === 1
                            ? " Un nouveau deck vide sera ouvert."
                            : ""}
                        </p>
                      )}
                      <button
                        className="button primary"
                        type="submit"
                        disabled={
                          !!busy ||
                          (deckAction.kind === "rename" && !renameValue.trim())
                        }
                      >
                        {deckAction.kind === "rename"
                          ? "Enregistrer"
                          : "Confirmer la suppression"}
                      </button>
                      <button
                        className="button secondary"
                        type="button"
                        disabled={!!busy}
                        onClick={() => setDeckAction(null)}
                      >
                        Annuler
                      </button>
                    </form>
                  ) : (
                    <div className="library-actions">
                      <button
                        className="button secondary"
                        disabled={!!busy}
                        onClick={() => {
                          setRenameValue(deck.name);
                          setLibraryError("");
                          setDeckAction({ id: deck.id, kind: "rename" });
                        }}
                      >
                        Renommer
                      </button>
                      <button
                        className="button secondary"
                        disabled={!!busy}
                        onClick={() => {
                          setLibraryError("");
                          setDeckAction({ id: deck.id, kind: "delete" });
                        }}
                      >
                        <Trash2 size={16} />
                        Supprimer
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <footer>
            <button
              className="button secondary"
              disabled={!!busy}
              onClick={() => setDialog(null)}
            >
              Fermer
            </button>
          </footer>
        </Dialog>
      )}
      {dialog === 'transfer' && (
        <Dialog title="Importer des decks" wide onClose={()=>{if(!busy)setDialog(null);}}>
          <div className="dialog-content">
            <p>Partage Atelier Proxy (.atelier.zip), ancienne sauvegarde JSON ou fichier YDK. L’import crée de nouveaux decks dans votre bibliothèque.</p>
            <button className="button secondary" disabled={!!busy} onClick={()=>importFile.current?.click()}>Choisir un fichier de decks</button>
            <label className="field-title">Lien public du deck
              <input aria-label="Lien public du deck" value={transferUrl} disabled={!!busy} onChange={e=>{setTransferUrl(e.target.value);setIncomingRemote(null);setIncomingDecks([]);}} placeholder="https://ygoprodeck.com/deck/… ou https://duelingnexus.com/editor/…" />
            </label>
            <p className="fine">Liens YGOPRODeck, Dueling Nexus partagés avec toute personne possédant le lien, et ydke://. Pour les autres sites, utilisez leur export YDK.</p>
            <p className="fine">La langue du site n’a pas d’importance : les cartes sont récupérées en français par leur identifiant. Les traductions de secours, lorsqu’elles existent, sont signalées comme provisoires et non officielles dans l’aperçu.</p>
            <button className="button secondary" disabled={!!busy||!transferUrl.trim()} onClick={inspectDeckLink}>Lire le lien</button>
            {incomingRemote && <label className="field-title">Cartes sans français officiel
              <select aria-label="Cartes sans français officiel" value={missingLanguage} disabled={!!busy} onChange={e=>setMissingLanguage(e.target.value)}><option value="fr">Français provisoire, si disponible</option><option value="en">Conserver l’anglais original</option></select>
              <small>Les cartes disposant déjà d’un texte officiel restent en français. Ce choix peut être changé carte par carte dans leur éditeur.</small>
            </label>}
            {(incomingRemote||incomingDecks.length>0) && <>
              <h3>Sections à importer</h3>
              <p>{incomingRemote ? incomingRemote.name : incomingDecks.map(d=>d.name).join(' · ')}</p>
              {SECTIONS.map(section=>{
                const count=incomingRemote ? incomingRemote[section].length : incomingDecks.reduce((n,d)=>n+d.entries.filter((e:any)=>sectionOf(e)===section).reduce((s:number,e:any)=>s+e.quantity,0),0);
                return <label className="multi-deck-select" key={section}><input type="checkbox" disabled={!!busy} checked={includedSections.includes(section)} onChange={e=>setIncludedSections(s=>e.target.checked?[...s,section]:s.filter(x=>x!==section))}/>{section==='main'?'Main Deck':section==='extra'?'Extra Deck':'Side Deck'} · {count} carte(s)</label>;
              })}
              <p className="fine">Les sections restent identifiées dans les decks importés. Les anciennes listes sans section sont classées en Main/Extra selon le type de carte ; leur Side ne peut pas être deviné.</p>
            </>}
            {transferError&&<p className="error" role="alert">{transferError}</p>}
            {busy&&<p role="status">{busy}</p>}
          </div>
          <footer><button className="button secondary" disabled={!!busy} onClick={()=>setDialog(null)}>Fermer</button><button className="button primary" disabled={!!busy||!includedSections.length||(!incomingRemote&&!incomingDecks.length)} onClick={confirmTransfer}>Importer les sections choisies</button></footer>
        </Dialog>
      )}
      {dialog === "import" && (
        <Dialog
          title="Coller une liste de cartes"
          onClose={() => {
            if (!busy) setDialog(null);
          }}
        >
          <div className="dialog-content">
            <p>
              Une carte par ligne, avec son nom français exact ou son numéro.
              Indiquez la quantité au début.
            </p>
            <label className="sr-only" htmlFor="deck-list">
              Liste de cartes
            </label>
            <textarea
              id="deck-list"
              value={importText}
              disabled={!!busy}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={
                "2x Floraison de Cendres et Joyeux Printemps\n1x Dragon Blanc aux Yeux Bleus"
              }
              rows={9}
            />
            <p className="fine">
              La liste est ajoutée au deck actuel. Les cartes non trouvées
              restent dans le champ pour correction.
            </p>
            {importErrors.map((e, i) => (
              <p className="error" role="alert" key={i}>
                {e}
              </p>
            ))}
          </div>
          <footer>
            <button
              className="button secondary"
              disabled={!!busy}
              onClick={() => setDialog(null)}
            >
              Annuler
            </button>
            <button
              className="button primary"
              disabled={!!busy || !importText.trim()}
              onClick={importList}
            >
              <Plus size={16} />
              Ajouter la liste
            </button>
          </footer>
        </Dialog>
      )}
      {dialog === "clear" && (
        <Dialog title="Vider ce deck ?" onClose={() => setDialog(null)}>
          <div className="dialog-content">
            <p>
              Les {count} cartes seront retirées de l’atelier. Vous pouvez
              conserver une sauvegarde JSON avec le bouton de téléchargement du
              deck.
            </p>
          </div>
          <footer>
            <button
              className="button secondary"
              onClick={() => setDialog(null)}
            >
              Garder le deck
            </button>
            <button
              className="button danger"
              onClick={() => {
                setEntries([]);
                setDialog(null);
              }}
            >
              Vider le deck
            </button>
          </footer>
        </Dialog>
      )}
      {dialog === "help" && (
        <Dialog
          title="Une impression à la bonne taille"
          onClose={() => setDialog(null)}
        >
          <div className="dialog-content help-content">
            <ol>
              <li>
                Choisissez du papier <strong>A4, orientation portrait</strong>.
              </li>
              <li>
                Réglez l’échelle sur <strong>100 % / Taille réelle</strong>.
                Désactivez « Ajuster » et les en-têtes/pieds de page du
                navigateur.
              </li>
              <li>
                Imprimez une première planche. La réglette du bas doit mesurer{" "}
                <strong>exactement 50 mm</strong>.
              </li>
              <li>
                Découpez les cartes en suivant leurs bords ou les repères.
                Chaque carte mesure <strong>59 × 86 mm</strong>.
              </li>
            </ol>
            <p>
              Le ZIP contient le PDF complet, les mêmes pages séparées et une
              sauvegarde du deck. Imprimez soit le PDF complet, soit les pages
              individuelles.
            </p>
            <p>
              Le choix de destination utilise « Enregistrer sous » quand le
              navigateur le permet. Sinon, activez « Toujours demander où
              enregistrer les fichiers » dans ses paramètres.
            </p>
            <p>
              Les cadres et les polices sont composés localement. Les modes 600
              et 1 200 ppp affinent les textes ; ils n’ajoutent pas de détails
              aux illustrations de l’API. Pour une illustration plus nette,
              importez une image haute définition.
            </p>
            <p>
              Avec les dos activés, le PDF alterne recto puis verso pour chaque
              feuille, y compris la dernière feuille incomplète. Chaque PDF
              individuel contient les deux faces. Sélectionnez le même
              retournement dans l’application et le pilote (bords longs
              conseillé). Les positions sont retournées, pas l’image en miroir.
              Le fond perdu reste extérieur aux 59 × 86 mm. Contrôlez
              l’alignement par transparence sur une feuille d’essai : le
              logiciel ne peut pas supprimer les écarts mécaniques de
              l’imprimante.
            </p>
            <p>
              L’export haute définition reste un PDF RVB, sans conversion CMJN
              ni certification PDF/X. Demandez à l’imprimeur ses exigences de
              couleur, de fond perdu et de mise en page.
            </p>
            <p className="fine">
              Données : YGOPRODeck. Moteur : lauqerm / YGO Carder. Modèles :
              Grezar, 9558able, SlackerMagician et icycatelf. L’application est
              indépendante de Konami. Les cartes sont identifiées comme proxies
              de test.
            </p>
          </div>
          <footer>
            <button className="button primary" onClick={() => setDialog(null)}>
              Compris
            </button>
          </footer>
        </Dialog>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
