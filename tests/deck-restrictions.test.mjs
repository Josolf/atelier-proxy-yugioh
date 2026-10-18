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

test('Prochaine banlist : officielle prioritaire, sinon changements annoncés sur la liste en vigueur', async () => {
  const { projectedBanlist, banlistChanges } = await import('../src/deck-restrictions.mjs');
  const current = { available: true, byKonami: { 1: 2, 2: 0 } };
  const entries = [1, 2, 3].map((id) => ({ key: `k${id}`, quantity: 3, card: { id, konami_id: id } }));
  assert.equal(projectedBanlist(current, []), null);
  const announced = projectedBanlist(current, [{ konamiId: 1, status: 0 }, { konamiId: 2, status: 3 }]);
  assert.deepEqual(announced.byKonami, { 1: 0 });
  const changes = banlistChanges(entries, current, announced);
  assert.deepEqual(changes.get('k1'), { from: 2, to: 0, stricter: true, announced: true });
  assert.deepEqual(changes.get('k2'), { from: 0, to: 3, stricter: false, announced: true });
  assert.equal(changes.has('k3'), false);
  const official = projectedBanlist({ ...current, upcoming: { effectiveDate: '2026-11-10', byKonami: { 3: 1 } } }, [{ konamiId: 1, status: 0 }]);
  assert.deepEqual([official.source, official.effectiveDate, official.ignoredAnnouncements], ['official', '2026-11-10', 1]);
  assert.deepEqual([...banlistChanges(entries, current, official).keys()], ['k1', 'k2', 'k3']);
});
