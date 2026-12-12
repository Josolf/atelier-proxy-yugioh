import {
  normalize,
  splitFrenchDatabaseText,
  splitEffects,
  looksEnglish,
} from "../src/domain.mjs";
import { provisionalFrench } from './french-fallbacks.mjs';
import { textSnapshot } from '../src/card-language.mjs';
import { normalizeCardText } from '../src/card-text.mjs';

export function applyFrench(card, text) {
  if(text)text={...text,desc:normalizeCardText(text.desc),
    ...(text.monster_desc != null ? {monster_desc:normalizeCardText(text.monster_desc)} : {}),
    ...(text.pend_desc != null ? {pend_desc:normalizeCardText(text.pend_desc)} : {})};
  const pendulum = card.frameType?.includes("pendulum");
  if (!text?.name || !text.desc || looksEnglish(text.desc)) return null;
  let effects;
  try {
    effects = pendulum
      ? splitEffects({ ...card, ...text })
      : { effect: text.desc, pendulumEffect: "" };
    if (
      !effects.effect ||
      (pendulum && !effects.pendulumEffect) ||
      looksEnglish(effects.effect) ||
      looksEnglish(effects.pendulumEffect)
    )
      return null;
  } catch {
    return null;
  }
  return {
    ...card,
    name: text.name,
    desc: pendulum
      ? `[ Effet Pendule ]\n${effects.pendulumEffect}\n\n[ Effet de Monstre ]\n${effects.effect}`
      : effects.effect,
    monster_desc: pendulum ? effects.effect : undefined,
    pend_desc: pendulum ? effects.pendulumEffect : undefined,
    language: "fr",
    translationError: undefined,
    translationNotice: text.translationNotice,
    textSource: text.textSource,
    textSourceUrl: text.textSourceUrl,
    textUpdatedAt: text.updatedAt,
  };
}

export function communityText(row) {
  if (!row.name || !row.desc || looksEnglish(row.desc)) return null;
  try {
    const sections = splitFrenchDatabaseText(row.desc);
    return {
      name: row.name.trim(),
      desc: normalizeCardText(row.desc),
      ...sections,
      textSource: "Team13fr / IgnisMulti",
      textSourceUrl: "https://github.com/Team13fr/IgnisMulti",
    };
  } catch {
    return null;
  }
}

export function mergeCatalog(snapshot, official = [], wiki = []) {
  const french = new Map(snapshot.french.map((c) => [c.id, c]));
  const community = new Map(snapshot.community.map((c) => [c.id, c]));
  const verified = new Map(official.map((c) => [c.id, c]));
  const wikiTexts = new Map(wiki.map(c=>[c.id,c]));
  // YGOPRODeck sometimes promotes another artwork to the main ID (e.g. Odd-Eyes
  // Pendulum Dragon 16178681 -> 16178683): French sources may still use the
  // previous one, so also try the alternative artwork IDs and the beta ID.
  const ids = (base) => [base.id, ...(base.card_images || []).map((i) => i.id), base.beta_id].filter(Boolean);
  const find = (map, base) => { for (const id of ids(base)) if (map.has(id)) return map.get(id); };
  return snapshot.english.map((base) => {
    const card = {
      ...base,
      name_en: base.name,
      englishText: textSnapshot({...base,language:'en',textSource:'YGOPRODeck EN'}),
      language: "en",
      translationError:
        "Texte français non disponible. Choisissez explicitement l’anglais original ou actualisez les textes du deck.",
    };
    const localized = find(french, base);
    const supplement = find(community, base);
    const fromApi = localized && {
      ...localized,
      textSource: "YGOPRODeck FR",
      textSourceUrl: "https://ygoprodeck.com/api-guide/",
    };
    return (
      applyFrench(card, find(verified, base)) ||
      applyFrench(card, fromApi) ||
      applyFrench(card, find(wikiTexts, base)) ||
      applyFrench(card, supplement) ||
      applyFrench(card, provisionalFrench(card)) ||
      card
    );
  });
}

// Card lookup by any identifier a deck may carry: the main password first,
// then alternative artwork IDs, then temporary pre-release IDs. YGOPRODeck
// sometimes promotes another artwork to the main ID, and decks built before a
// release keep the beta ID (e.g. 101402092).
export function indexCards(cards) {
  const index = new Map(cards.map((c) => [c.id, c]));
  for (const c of cards)
    for (const art of c.card_images || [])
      if (!index.has(art.id)) index.set(art.id, c);
  for (const c of cards)
    if (c.beta_id && !index.has(c.beta_id)) index.set(c.beta_id, c);
  return index;
}

const searchIndex=new WeakMap();
const nameOrder=new Intl.Collator('fr');
function indexed(card) {
  const source=JSON.stringify([card.name,card.name_en,card.archetype,card.aliases,card.beta_id]);
  const saved=searchIndex.get(card);
  if(saved?.source===source)return saved;
  const names=[card.name,card.name_en,...(card.aliases||[])].filter(Boolean).map(normalize);
  const fields=normalize([...names,card.archetype||''].join(' '));
  const numbers=[card.id,card.beta_id,...(card.card_images||[]).map(i=>i.id)].filter(Boolean).map(String);
  const result={source,names,fields,numbers,words:[...new Set(fields.split(' '))],compact:names.map(n=>n.replaceAll(' ',''))};
  searchIndex.set(card,result);
  return result;
}
export function isExactSearch(card,query) {
  const q=normalize(query);
  return indexed(card).names.includes(q)||indexed(card).numbers.includes(q);
}
export function searchCards(cards, query) {
  const q = normalize(query),
    words = q.split(" ");
  if (!q) return [];
  const exact = (c) => indexed(c).names.includes(q)||indexed(c).numbers.includes(q);
  return cards
    .filter((c) => exact(c) || words.every((w) => indexed(c).fields.includes(w)))
    .sort(
      (a, b) =>
        Number(exact(b)) - Number(exact(a)) ||
        nameOrder.compare(a.name,b.name),
    );
}

// Search filters from the result panel. "extra" groups Extra Deck monsters;
// level also matches Xyz ranks and Link ratings, as printed on the card.
export const FILTER_CATEGORIES=['monster','spell','trap','extra'];
export function normalizeFilters(raw={}) {
  const filters={};
  if(FILTER_CATEGORIES.includes(raw.category))filters.category=raw.category;
  if(/^[A-Z]{3,6}$/.test(raw.attribute||''))filters.attribute=raw.attribute;
  const level=Number(raw.level);
  if(raw.level!==''&&raw.level!=null&&Number.isInteger(level)&&level>=0&&level<=13)filters.level=level;
  return filters;
}
export function matchesFilters(card,filters) {
  const frame=card.frameType||'';
  if(filters.category==='spell'&&!frame.startsWith('spell'))return false;
  if(filters.category==='trap'&&!frame.startsWith('trap'))return false;
  if(filters.category==='monster'&&/^(spell|trap|skill)/.test(frame))return false;
  if(filters.category==='extra'&&!/^(fusion|synchro|xyz|link)/.test(frame))return false;
  if(filters.attribute&&card.attribute!==filters.attribute)return false;
  if(filters.level!=null&&(card.linkval??card.level)!==filters.level)return false;
  return true;
}
export const hasFilters=filters=>Object.keys(filters).length>0;

// Bounded typo matching, including adjacent letter transpositions.
function distance(a,b,limit) {
  if(Math.abs(a.length-b.length)>limit)return limit+1;
  let previous=Array.from({length:b.length+1},(_,i)=>i),older;
  for(let i=1;i<=a.length;i++){
    const row=[i];
    for(let j=1;j<=b.length;j++){
      row[j]=Math.min(previous[j]+1,row[j-1]+1,previous[j-1]+Number(a[i-1]!==b[j-1]));
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])row[j]=Math.min(row[j],older[j-2]+1);
    }
    if(Math.min(...row)>limit)return limit+1;
    older=previous;previous=row;
  }
  return previous[b.length];
}
export function suggestCards(cards,query) {
  const q=normalize(query);
  if(q.length<4||/^\d+$/.test(q))return [];
  const words=q.split(' '),compact=q.replaceAll(' ','');
  if(words.length>16)return [];
  const ranked=[];
  for(const card of cards){
    const index=indexed(card);
    // Deliberately targeted synonym, not a broad semantic substitution.
    if(q==='faille dimensionnelle'&&card.id===81674782){ranked.push({card,score:0});continue;}
    if(index.compact.includes(compact)){ranked.push({card,score:0});continue;}
    let score=0,valid=true;
    for(const word of words){
      if(index.fields.includes(word))continue;
      const limit=word.length>=7?2:word.length>=4?1:0;
      if(!limit){valid=false;break;}
      let best=limit+1;
      for(const candidate of index.words){
        best=Math.min(best,distance(word,candidate,limit));
        if(best===1)break;
      }
      if(best>limit){valid=false;break;}
      score+=best;
    }
    if(valid&&score<=Math.max(1,Math.min(3,Math.floor(compact.length/5))))ranked.push({card,score});
  }
  return ranked.sort((a,b)=>a.score-b.score||nameOrder.compare(a.card.name,b.card.name)).slice(0,12).map(r=>r.card);
}
