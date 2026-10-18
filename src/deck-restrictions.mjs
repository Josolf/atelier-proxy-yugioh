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

export const STATUS_LABELS = ['Interdite', 'Limitée à 1', 'Semi-limitée à 2', 'Illimitée'];
const statusOf = (list, konamiId) => list?.byKonami?.[konamiId] ?? 3;

// The list a deck can be checked against before it takes effect: the official
// next list once Konami publishes it, otherwise the changes the user noted from
// announcements (non-official, status 3 = released) applied over the current list.
export function projectedBanlist(list, anticipated = []) {
  if (!list?.available) return null;
  if (list.upcoming)
    return { available: true, byKonami: list.upcoming.byKonami, effectiveDate: list.upcoming.effectiveDate, source: 'official', ignoredAnnouncements: anticipated.length };
  if (!anticipated.length) return null;
  const byKonami = { ...list.byKonami };
  for (const change of anticipated) {
    if (change.status === 3) delete byKonami[change.konamiId];
    else byKonami[change.konamiId] = change.status;
  }
  return { available: true, byKonami, effectiveDate: null, source: 'announced', announced: new Set(anticipated.map((c) => String(c.konamiId))) };
}

// Deck cards whose status differs between the current and the projected list.
export function banlistChanges(entries, current, projected) {
  const changes = new Map();
  if (!current?.available || !projected) return changes;
  for (const entry of entries) {
    const id = entry.card.konami_id;
    if (!id) continue;
    const from = statusOf(current, id), to = statusOf(projected, id);
    if (from !== to) changes.set(entry.key, { from, to, stricter: to < from, announced: projected.source === 'announced' });
  }
  return changes;
}
