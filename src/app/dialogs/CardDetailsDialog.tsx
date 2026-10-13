import React from "react";
import { cardFields, frameLabel } from "../../domain.mjs";
import { chooseLanguage } from "../../card-language.mjs";
import type { CardData } from "../../render";
import { Plus, Star } from "lucide-react";
import { Dialog } from "../components";
import { addable } from "../api";

export function CardDetailsDialog({card,onClose,favorite,onToggleFavorite,onAdd,busy}:{card:CardData;onClose:()=>void;favorite:boolean;onToggleFavorite:(card:CardData)=>void;onAdd:(card:CardData)=>void;busy:string}) {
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
    <footer>
      <button className="button secondary" onClick={()=>onToggleFavorite(card)} aria-pressed={favorite}><Star size={16} fill={favorite?'currentColor':'none'}/>{favorite?'Retirer des favoris':'Ajouter aux favoris'}</button>
      <button className="button secondary" onClick={onClose}>Fermer</button>
      <button className="button primary" disabled={!!busy} onClick={()=>{onAdd(addable(card));onClose();}}><Plus size={16}/>{card.translationError?'Ajouter en anglais':'Ajouter au deck'}</button>
    </footer>
  </Dialog>;
}
