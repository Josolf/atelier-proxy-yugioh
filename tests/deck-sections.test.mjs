import {test} from 'node:test';
import assert from 'node:assert/strict';
import {moveEntry,sectionTitle,entriesForSection,sectionCountLabel} from '../src/deck-sections.mjs';
import {sectionOf} from '../src/deck-transfer.mjs';

test('Disabled copies are counted separately and displayed last without changing saved order',()=>{
  const entries=[
    {key:'off',quantity:2,disabled:true,card:{type:'Synchro Monster'}},
    {key:'on',quantity:3,section:'extra'},
    {key:'side',quantity:1,section:'side',disabled:true},
    {key:'on2',quantity:1,section:'extra',disabled:false},
    {key:'off2',quantity:1,section:'extra',disabled:true},
  ];
  assert.deepEqual(entriesForSection(entries,'extra').map(e=>e.key),['on','on2','off','off2']);
  assert.equal(sectionCountLabel(entries,'extra'),'7 cartes (4 actives + 3 désactivées)');
  assert.equal(sectionCountLabel(entries,'side'),'1 carte (0 active + 1 désactivée)');
  assert.equal(sectionCountLabel(entries,'main'),'0 carte(s)');
  assert.deepEqual(entries.map(e=>e.key),['off','on','side','on2','off2']);
  const restored=entries.map(e=>e.key==='off'?{...e,disabled:false}:e);
  assert.deepEqual(entriesForSection(restored,'extra').map(e=>e.key),['off','on','on2','off2']);
});

test('Moving a line preserves all copies, artwork and language without merging',()=>{
  const entries=[{key:'a',section:'main',quantity:3,artId:42,customArt:'data:image/png;base64,test',crop:{zoom:1.2,x:10,y:20},card:{id:1,languageChoice:'en'}},{key:'b',section:'side',quantity:1,card:{id:1}}];
  const moved=moveEntry(entries,'a','side');
  assert.deepEqual(moved,[{...entries[0],section:'side'},entries[1]]);
  assert.equal(entries[0].section,'main');
  assert.equal(moved[0].card,entries[0].card);
  assert.equal(moved.reduce((n,e)=>n+e.quantity,0),4);
});
test('Every section sorts by type then French name, retaining disabled entries at the end',()=>{
  for(const section of ['main','extra','side']){
    const types=['Trap Card','Spell Card','Link Monster','XYZ Pendulum Effect Monster','Synchro Tuner Monster','Fusion Pendulum Effect Monster','Pendulum Effect Monster','Ritual Effect Monster','Effect Monster','Normal Monster'];
    const entries=types.map((type,i)=>({key:String(i),section,quantity:1,card:{type,name:'Carte'}}));
    entries.unshift({key:'disabled',section,quantity:2,disabled:true,card:{type:'Normal Monster',name:'A'}});
    entries.push({key:'alpha',section,quantity:3,card:{type:'Effect Monster',name:'Éclair'}});
    entries.push({key:'first',section,quantity:1,card:{type:'Effect Monster',name:'Abeille'}});
    const before=structuredClone(entries);
    assert.deepEqual(entriesForSection(entries,section).map(e=>e.key),['9','first','8','alpha','7','6','5','4','3','2','1','0','disabled']);
    assert.deepEqual(entries,before);
  }
});
test('Legacy inferred sections become explicit when moved',()=>{
  const entries=[{key:'a',quantity:1,card:{type:'Synchro Monster'}}];
  assert.equal(sectionOf(entries[0]),'extra');
  assert.equal(sectionOf(moveEntry(entries,'a','main')[0]),'main');
  assert.equal(sectionTitle('extra'),'Extra Deck');
});
test('Invalid moves fail without changing the input',()=>{
  const entries=[{key:'a',section:'main'}];
  assert.throws(()=>moveEntry(entries,'a','other'),/Section invalide/);
  assert.throws(()=>moveEntry(entries,'missing','side'),/introuvable/);
  assert.deepEqual(entries,[{key:'a',section:'main'}]);
});
