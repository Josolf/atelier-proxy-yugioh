import React from "react";

import { sectionOf, SECTIONS } from "../../deck-transfer.mjs";

import { Dialog } from "../components";

export function TransferDialog({ busy, setDialog, importFile, transferUrl, setTransferUrl, setIncomingRemote, setIncomingDecks, inspectDeckLink, incomingRemote, missingLanguage, setMissingLanguage, incomingDecks, includedSections, setIncludedSections, transferError, confirmTransfer }: any) {
  return (
        <Dialog title="Importer des decks" wide onClose={()=>{if(!busy)setDialog(null);}}>
          <div className="dialog-content">
            <p>Partage Atelier Proxy (.atelier.zip), ancienne sauvegarde JSON ou fichier YDK. L’import crée de nouveaux decks dans votre bibliothèque.</p>
            <button className="button secondary" disabled={!!busy} onClick={()=>importFile.current?.click()}>Choisir un fichier de decks</button>
            <label className="field-title">Lien public du deck
              <input aria-label="Lien public du deck" value={transferUrl} disabled={!!busy} onChange={e=>{setTransferUrl(e.target.value);setIncomingRemote(null);setIncomingDecks([]);}} placeholder="https://ygoprodeck.com/deck/…, masterduelmeta.com/top-decks/…, duelingnexus.com/editor/…" />
            </label>
            <p className="fine">Liens YGOPRODeck, Master Duel Meta (Top Decks), Dueling Nexus partagés avec toute personne possédant le lien, et ydke://. Duelingbook : « Download Deck » au format YDKe (lien à coller ici) ou YDK (fichier). Pour les autres sites, utilisez leur export YDK.</p>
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
  );
}
