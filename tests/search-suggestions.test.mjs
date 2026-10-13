import {test} from 'node:test';
import assert from 'node:assert/strict';
import {searchCards,suggestCards} from '../server/catalog-merge.mjs';
const cards=[
  {id:81674782,name:'Fissure Dimensionnelle',name_en:'Dimensional Fissure'},
  {id:14558127,name:'Floraison de Cendres et Joyeux Printemps',name_en:'Ash Blossom & Joyous Spring'},
  {id:89631139,name:'Dragon Blanc aux Yeux Bleus',name_en:'Blue-Eyes White Dragon'},
];
test('Typos, transpositions, missing spaces and targeted synonyms are suggestions only',()=>{
  for(const [q,id] of [['faille dimensionnelle',81674782],['fissure dimensoinnelle',81674782],['florason de cendre',14558127],['dragonblancauxyeuxbleus',89631139],['blue eyes whiet dragon',89631139]]){
    assert.equal(searchCards(cards,q).length,0,q);
    assert.equal(suggestCards(cards,q)[0]?.id,id,q);
  }
});
test('Exact searches stay intact; short, numeric and unrelated queries are not guessed',()=>{
  assert.equal(searchCards(cards,'FISSURE DIMENSIONNELLE')[0].id,81674782);
  assert.equal(searchCards(cards,'89631139')[0].id,89631139);
  for(const q of ['','dr','89631138','avion banane'])assert.deepEqual(suggestCards(cards,q),[]);
});
test('Cached names update when translations or aliases change',()=>{
  const card={id:1,name:'Ancien nom'};
  assert.equal(searchCards([card],'ancien').length,1);
  card.name='Nouveau nom';card.aliases=['Autre appellation'];
  assert.equal(searchCards([card],'ancien').length,0);
  assert.equal(searchCards([card],'autre appellation').length,1);
});
