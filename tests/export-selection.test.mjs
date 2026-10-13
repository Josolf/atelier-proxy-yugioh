import test from 'node:test';
import assert from 'node:assert/strict';
import {selectedEntries} from '../src/export-selection.mjs';
import {combinedSheets} from '../src/multi-deck.mjs';
const entries=[{key:'a',quantity:3,card:{id:1},artId:1,section:'main',crop:{zoom:1.2,x:40,y:50}},{key:'b',quantity:2,card:{id:1},artId:2,section:'side'}];
test('Export subset: quantities, alternative artworks and sections preserved without changing deck',()=>{
  const selected=selectedEntries(entries,{a:1,b:0});
  assert.deepEqual(selected,[{...entries[0],quantity:1}]);assert.equal(entries[0].quantity,3);
  assert.deepEqual(selectedEntries(entries,null),entries);
  assert.deepEqual(selectedEntries(entries,{}),[]);
  assert.deepEqual(selectedEntries(entries,{a:99,deleted:4}),[entries[0]]);
});
test('Combined export fills the last page using selected cards from the next deck',()=>{
  const decks=[{entries:[{...entries[0],quantity:8}]},{entries:selectedEntries(entries,{b:2})}];
  const sheets=combinedSheets(decks);
  assert.equal(sheets.length,2);assert.equal(sheets[0].length,9);assert.equal(sheets[1].length,1);
  assert.equal(sheets[0][8].artId,2);assert.equal(sheets[1][0].section,'side');
});
