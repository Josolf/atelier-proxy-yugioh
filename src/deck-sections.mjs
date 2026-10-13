import {SECTIONS,sectionOf} from './deck-transfer.mjs';
export const sectionTitle = section => ({main:'Main Deck',extra:'Extra Deck',side:'Side Deck'})[section];
const frenchNames=new Intl.Collator('fr',{sensitivity:'base',numeric:true});
function cardTypeOrder(card={}) {
  const type=`${card.type||''} ${card.frameType||''}`.toLowerCase();
  if(/spell/.test(type))return 8;
  if(/trap/.test(type))return 9;
  // Hybrid Pendulum cards stay with their Extra Deck summoning category.
  if(/fusion/.test(type))return 4;
  if(/synchro/.test(type))return 5;
  if(/xyz/.test(type))return 6;
  if(/link/.test(type))return 7;
  if(/ritual/.test(type))return 2;
  if(/pendulum/.test(type)||card.isPendulum)return 3;
  if(/normal/.test(type))return 0;
  if(/monster|effect|tuner|flip|spirit|union|gemini/.test(type))return 1;
  return 10;
}
export function entriesForSection(entries,section) {
  const matching=entries.filter(entry=>sectionOf(entry)===section);
  // Presentation only: never mutate saved entries, quantities or section assignments.
  return matching.sort((a,b)=>
    Number(a.disabled===true)-Number(b.disabled===true)||
    cardTypeOrder(a.card)-cardTypeOrder(b.card)||
    frenchNames.compare(a.card?.name||'',b.card?.name||'')
  );
}
export function sectionCountLabel(entries,section) {
  const matching=entries.filter(entry=>sectionOf(entry)===section);
  const total=matching.reduce((n,entry)=>n+entry.quantity,0);
  const disabled=matching.filter(entry=>entry.disabled===true).reduce((n,entry)=>n+entry.quantity,0);
  if(!disabled)return `${total} carte(s)`;
  const active=total-disabled;
  return `${total} carte${total>1?'s':''} (${active} active${active>1?'s':''} + ${disabled} désactivée${disabled>1?'s':''})`;
}
export function moveEntry(entries,key,section) {
  if(!SECTIONS.includes(section))throw Error('Section invalide.');
  if(!entries.some(e=>e.key===key))throw Error('Carte à déplacer introuvable.');
  // Do not merge: two copies may have different art, crops or language choices.
  return entries.map(e=>e.key===key?{...e,section}:e);
}
