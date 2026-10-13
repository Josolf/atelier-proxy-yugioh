import React, { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, LoaderCircle, RotateCcw } from "lucide-react";
import { defaultCrop } from "../../domain.mjs";
import { sectionOf } from "../../deck-transfer.mjs";
import { chooseLanguage, chooseTextSource, hasOfficialFrench, textSnapshot } from "../../card-language.mjs";
import { renderCard, loadImage, type Entry, type Rendered } from "../../render";
import { api } from "../api";
import { Dialog, OptionHelp } from "../components";

export function ArtEditor({
  entry,
  mark,
  onSave,
  onClose,
}: {
  entry: Entry;
  mark: string;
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
        renderCard(draft, 350, mark).then(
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
