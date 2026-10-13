// Disabled entries are retained for sharing, but are not part of the active deck.
export function deckRestrictions(entries,list) {
  const warnings=new Map();
  if(!list?.available)return warnings;
  const knownIds=new Map(entries.filter(e=>e.card.konami_id).map(e=>[String(e.card.id),String(e.card.konami_id)]));
  const identity=card=>card.konami_id?`konami:${card.konami_id}`:knownIds.has(String(card.id))?`konami:${knownIds.get(String(card.id))}`:`card:${card.id}`;
  const totals=new Map();
  for(const entry of entries)if(entry.disabled!==true){
    const id=identity(entry.card);
    totals.set(id,(totals.get(id)||0)+entry.quantity);
  }
  for(const entry of entries){
    const konamiId=entry.card.konami_id||knownIds.get(String(entry.card.id));
    if(!konamiId)continue; // Unknown status is not confirmation of legality.
    const limit=list.byKonami?.[konamiId]??3;
    const total=totals.get(identity(entry.card))||0;
    if(limit===0)warnings.set(entry.key,{label:'Interdite',title:'Carte interdite en TCG Advanced. Elle reste exportable.'});
    else if(entry.disabled!==true&&total>limit)warnings.set(entry.key,{
      label:`${total} / ${limit} autorisée${limit>1?'s':''}`,
      title:`${total} exemplaires actifs au total dans Main, Extra et Side Deck ; limite de ${limit}. Les exemplaires désactivés sont exclus du calcul. L’export reste possible.`,
    });
  }
  return warnings;
}
