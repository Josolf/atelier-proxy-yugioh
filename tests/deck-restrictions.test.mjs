import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deckRestrictions} from '../src/deck-restrictions.mjs';
const list={available:true,byKonami:{10:1,20:2,30:0}};
const entry=(key,id,quantity,extra={})=>({key,card:{id,konami_id:id},quantity,...extra});
test('Restrictions aggregate copies across sections and alternate artwork, excluding disabled entries',()=>{
  const entries=[entry('a',10,1,{section:'main',artId:1}),entry('b',10,1,{section:'side',artId:2}),entry('c',10,3,{disabled:true}),entry('d',20,2),entry('e',30,1,{disabled:true})];
  const warnings=deckRestrictions(entries,list);
  assert.equal(warnings.get('a').label,'2 / 1 autorisée');
  assert.equal(warnings.get('b').label,'2 / 1 autorisée');
  assert.equal(warnings.has('c'),false);
  assert.equal(warnings.has('d'),false);
  assert.equal(warnings.get('e').label,'Interdite');
  assert.equal(deckRestrictions(entries.map(e=>e.key==='b'?{...e,disabled:true}:e),list).has('a'),false);
});
test('Unknown or unavailable status is not guessed; ordinary cards have a three-copy limit',()=>{
  assert.equal(deckRestrictions([entry('a',40,4)],list).get('a').label,'4 / 3 autorisées');
  assert.equal(deckRestrictions([entry('a',10,4)],{available:false}).size,0);
  assert.equal(deckRestrictions([{key:'u',card:{id:50},quantity:4}],list).size,0);
});
