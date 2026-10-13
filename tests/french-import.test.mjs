import test from 'node:test';
import assert from 'node:assert/strict';
import { provisionalFrench } from '../server/french-fallbacks.mjs';
import { mergeCatalog } from '../server/catalog-merge.mjs';
import { createCatalog } from '../server/catalog.mjs';
import { resolveDeck } from '../server/deck-resolve.mjs';
import { cardFields } from '../src/domain.mjs';
import {chooseLanguage,languageBadge,hasOfficialFrench} from '../src/card-language.mjs';
import {refreshDeckTexts} from '../server/deck-refresh.mjs';
import {packDecks,unpackDecks} from '../src/deck-transfer.mjs';

const raw = [
  { id:27118421, name:'Starving Venom Fusion Dragon, Four Heavenly Dragons',
    desc:'2 DARK monsters on the field\n(This card is always treated as a "Predaplant" card.)\nIf this card is Special Summoned: You can target 1 other face-up monster on the field; change its ATK to 0, negate its effects, also it becomes DARK. When your opponent activates a card or effect (Quick Effect): You can Fusion Summon 1 DARK Fusion Monster from your Extra Deck using DARK monsters on either field, including this card. You can only use each effect of "Starving Venom Fusion Dragon, Four Heavenly Dragons" once per turn.' },
  { id:82370493, name:'Predaplant Daredevil',
    desc:'1 "Predaplant" monster + 1 Level 1 monster\nMust first be either Fusion Summoned, or Special Summoned (from your Extra Deck) by Tributing 1 monster on either field with a Predator Counter and 1 "Predaplant" monster you control. During the Main Phase, if this card was Special Summoned this turn (Quick Effect): You can target Spells/Traps on the field, up to the number of monsters with a Predator Counter; destroy them. You can only use this effect of "Predaplant Daredevil" once per turn.' },
].map(c=>({...c,type:'Fusion Monster',frameType:'fusion',race:'Dragon',card_images:[{id:c.id}],atk:2800,def:2000,level:8}));
const snapshot=()=>({version:3,updatedAt:Date.now(),english:raw,french:[],community:[]});
const provider=()=>({entries:async()=>[],resolve:async()=>undefined,resetFailures(){},search:async()=>[]});

test('Deux nouvelles Fusions : texte FR provisoire complet, attributs et données préservés',()=>{
  const cards=mergeCatalog(snapshot());
  for(let i=0;i<cards.length;i++){
    const card=cards[i];
    assert.equal(card.language,'fr');
    assert.match(card.translationNotice,/non officielle/);
    assert.equal(card.name_en,raw[i].name);
    assert.equal(card.atk,raw[i].atk);
    assert.deepEqual(card.card_images,raw[i].card_images);
    assert.doesNotThrow(()=>cardFields(card));
  }
  assert.match(cards[0].desc,/dont cette carte/);
  assert.match(cards[1].desc,/que vous contrôlez/);
  assert.match(cards[1].desc,/a été Invoquée Spécialement ce tour/);
});
test('Un erratum, une autre langue source ou une autre carte ne réutilise pas une traduction inadaptée',()=>{
  assert.equal(provisionalFrench({...raw[0],desc:raw[0].desc.replace('change its ATK to 0','change its ATK to 1000')}),null);
  assert.equal(provisionalFrench({...raw[0],desc:'Un texte différent.'}),null);
  assert.equal(provisionalFrench({...raw[0],id:999}),null);
  assert.ok(provisionalFrench({...raw[0],desc:raw[0].desc.replaceAll('\n','\r\n')}));
});
test('Import traduit et priorité aux textes FR disponibles, sans verrouiller une traduction provisoire',async()=>{
  const official=provider();
  const catalog=createCatalog({wiki:{resolve:async()=>undefined},cache:'.',readSnapshot:async()=>snapshot(),official});
  const d=await resolveDeck({name:'English deck',main:[],extra:[raw[0].id,raw[0].id,raw[1].id],side:[raw[1].id]},catalog);
  assert.deepEqual(d.entries.map(e=>[e.quantity,e.section]),[[2,'extra'],[1,'extra'],[1,'side']]);
  assert.ok(d.entries.every(e=>e.card.language==='fr'));
  official.resolve=async c=>({id:c.id,name:'Nom officiel',desc:'Texte français officiel.',textSource:'Konami FR',updatedAt:Date.now()});
  const upgraded=(await catalog.ids([raw[0].id])).data[0];
  assert.equal(upgraded.name,'Nom officiel');
  assert.equal(upgraded.translationNotice,undefined);
  const source=snapshot();source.french=[{id:raw[0].id,name:'Nom API',desc:'Texte français disponible.'}];
  assert.equal(mergeCatalog(source)[0].name,'Nom API');
});
test('Erreur exploitable : indique précisément la carte non traduite, sans perdre des exemplaires',async()=>{
  const card={...raw[0],id:999,card_images:[{id:999}],translationError:'Texte FR absent.'};
  await assert.rejects(()=>resolveDeck({main:[999],extra:[],side:[]},{get:async()=>[card],ids:async()=>({data:[card]})}),/Starving Venom.*999.*Aucun deck importé/);
});

test('Choix EN/FR réversible, icônes et partage : texte anglais uniquement sur choix explicite',async()=>{
  const fr=mergeCatalog(snapshot())[0];
  const en=chooseLanguage(fr,'en');
  assert.equal(en.name,raw[0].name);
  assert.equal(en.desc,raw[0].desc);
  assert.equal(cardFields(en).region,'en');
  assert.deepEqual(cardFields(en).typeAbility,['Dragon']);
  assert.equal(languageBadge(en).label,'EN');
  assert.equal(languageBadge(fr).label,'FR*');
  assert.throws(()=>cardFields({...en,languageChoice:undefined}),/français incomplet/);
  const restored=chooseLanguage(en,'fr');
  assert.equal(restored.desc,fr.desc);
  assert.equal(cardFields(restored).region,'fr');
  const [shared]=await unpackDecks(await packDecks([{name:'Bilingue',entries:[{key:'a',card:en,quantity:2,artId:en.id}],settings:{}}]));
  assert.equal(chooseLanguage(shared.entries[0].card,'fr').desc,fr.desc);
});
test('Anglais : Magie et Pendule conservent leurs types et les deux effets',()=>{
  const spell={...raw[0],language:'en',languageChoice:'en',frameType:'spell',race:'Normal'};
  assert.deepEqual(cardFields(spell).typeAbility,['Spell Card']);
  const pend={...raw[0],language:'en',languageChoice:'en',frameType:'effect_pendulum',scale:4,pend_desc:'You can draw 1 card.',monster_desc:'Once per turn: You can draw 1 card.'};
  assert.equal(cardFields(pend).pendulumEffect,pend.pend_desc);
  assert.equal(cardFields(pend).effect,pend.monster_desc);
});
test('Reload : mise à jour officielle sans perte d’illustration, quantité, section ou recadrage',async()=>{
  const original=chooseLanguage(mergeCatalog(snapshot())[0],'en');
  const entry={key:'stable',card:original,quantity:3,section:'side',artId:original.id,customArt:'data:image/png;base64,AQID',crop:{zoom:1.2,x:10,y:80},artSource:'original'};
  const fresh={...original,name:'Nom officiel',desc:'Effet français officiel.',language:'fr',textSource:'Konami FR',languageChoice:undefined,card_images:[{id:987}]};
  const catalog={refresh:async()=>({}),ids:async(ids,opts)=>{assert.equal(opts.retryFrench,true);return {data:[fresh]};}};
  const result=await refreshDeckTexts([entry],catalog);
  assert.equal(result.official,1);
  assert.equal(hasOfficialFrench(result.entries[0].card),true);
  assert.equal(languageBadge(result.entries[0].card),null);
  assert.deepEqual({...result.entries[0],card:entry.card},entry);
  assert.deepEqual(result.entries[0].card.card_images,entry.card.card_images);
});
test('Reload sans officiel ou en panne : choix anglais conservé, aucun écrasement des textes officiels',async()=>{
  const fr=mergeCatalog(snapshot())[0], en=chooseLanguage(fr,'en');
  const entry={key:'a',card:en,quantity:1,artId:en.id};
  const catalog={refresh:async()=>({error:'Réseau absent'}),ids:async()=>({data:[fr]})};
  const result=await refreshDeckTexts([entry],catalog);
  assert.equal(result.entries[0].card.languageChoice,'en');
  assert.equal(result.official,0);
  assert.match(result.warnings[0],/Réseau absent/);
  const official={...entry,card:{...fr,textSource:'Konami FR',translationNotice:undefined}};
  assert.deepEqual((await refreshDeckTexts([official],catalog)).entries[0],official);
});
test('Import avec option EN : français officiel conservé, cartes non officielles en anglais',async()=>{
  const source=snapshot();source.french=[{id:raw[0].id,name:'Nom API',desc:'Effet officiel.'}];
  const catalog=createCatalog({wiki:{resolve:async()=>undefined},cache:'.',official:provider(),readSnapshot:async()=>source});
  const result=await resolveDeck({main:[],extra:raw.map(c=>c.id),side:[],missingLanguage:'en'},catalog);
  assert.equal(result.entries[0].card.language,'fr');
  assert.equal(result.entries[1].card.languageChoice,'en');
});
