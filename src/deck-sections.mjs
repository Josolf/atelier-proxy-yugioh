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
export const SORT_ORDERS={type:'Type de carte',name:'Nom',level:'Niveau / Rang',atk:'ATK'};
const byName=(a,b)=>frenchNames.compare(a.card?.name||'',b.card?.name||'');
const descending=key=>(a,b)=>(b.card?.[key]??-1)-(a.card?.[key]??-1);
const comparators={
  type:(a,b)=>cardTypeOrder(a.card)-cardTypeOrder(b.card)||byName(a,b),
  name:byName,
  level:(a,b)=>descending('level')(a,b)||cardTypeOrder(a.card)-cardTypeOrder(b.card)||byName(a,b),
  atk:(a,b)=>descending('atk')(a,b)||byName(a,b),
};
export function entriesForSection(entries,section,{sort='type',hideDisabled=false}={}) {
  const matching=entries.filter(entry=>sectionOf(entry)===section&&!(hideDisabled&&entry.disabled===true));
  // Presentation only: never mutate saved entries, quantities or section assignments.
  return matching.sort((a,b)=>
    Number(a.disabled===true)-Number(b.disabled===true)||
    (comparators[sort]||comparators.type)(a,b)
  );
}
// Official deck sizes, counted on active copies only. Advisory: exports stay possible.
const LIMITS={main:{min:40,max:60},extra:{max:15},side:{max:15}};
export function sectionLimitWarning(entries,section) {
  const total=entries.filter(e=>sectionOf(e)===section&&e.disabled!==true).reduce((n,e)=>n+e.quantity,0);
  const {min,max}=LIMITS[section];
  if(!entries.length)return null;
  if(min&&total<min)return {label:`${total} / ${min} minimum`,title:`Un Main Deck compte de ${min} à ${max} cartes. L’impression reste possible.`};
  if(total>max)return {label:`${total} / ${max} maximum`,title:`${sectionTitle(section)} : ${max} cartes au maximum en tournoi. L’impression reste possible.`};
  return null;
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
