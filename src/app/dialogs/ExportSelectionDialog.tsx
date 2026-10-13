import React from "react";


import { sectionOf, SECTIONS } from "../../deck-transfer.mjs";

import { sectionTitle } from "../../deck-sections.mjs";
import { selectedEntries } from "../../export-selection.mjs";
import type { Entry } from "../../render";
import { Dialog } from "../components";



export function ExportSelectionDialog({ selectionEditor, setSelectionEditor, setExportSelections }: any) {
  return (<>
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
  </>);
}
