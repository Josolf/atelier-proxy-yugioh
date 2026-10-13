import test from 'node:test';
import assert from 'node:assert/strict';
import {printPages,expandDeck} from '../src/domain.mjs';
import {combinedSheets} from '../src/multi-deck.mjs';
import {packDecks,unpackDecks} from '../src/deck-transfer.mjs';
import {createPdf} from '../src/pdf.mjs';
const card={id:1,name:'Carte',desc:'Texte',type:'Effect Monster',frameType:'effect',card_images:[{id:1}]};
const entries=[{key:'off',card,quantity:9,artId:1,disabled:true},{key:'on',card,quantity:1,artId:1}];
test('Disabled copies never enter print sheets, backs or combined PDFs',()=>{
  assert.equal(expandDeck(entries).length,10);
  const pages=printPages(entries,{duplex:true});
  assert.equal(pages.length,2);assert.equal(pages[0].items.length,1);assert.equal(pages[1].items.length,1);
  assert.equal(pages[0].items[0].entry.key,'on');
  const sheets=combinedSheets([{entries},{entries:[{...entries[1],quantity:8}]}]);
  assert.equal(sheets.length,1);assert.equal(sheets[0].length,9);
  assert.deepEqual(printPages([entries[0]]),[]);
  assert.throws(()=>expandDeck([{...entries[0],disabled:'false'}]),/État/);
});
test('All-disabled PDF rejected, shared deck retains disabled state',async()=>{
  await assert.rejects(()=>createPdf([entries[0]],new Map()),/au moins une carte/);
  const [restored]=await unpackDecks(await packDecks([{name:'Test',entries,settings:{}}]));
  assert.equal(restored.entries.length,2);assert.equal(restored.entries[0].disabled,true);
  assert.equal(restored.entries[0].quantity,9);assert.equal(printPages(restored.entries)[0].items.length,1);
});
