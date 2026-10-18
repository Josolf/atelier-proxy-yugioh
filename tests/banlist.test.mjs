import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createBanlist,listDates,parseBanlist} from '../server/banlist.mjs';
const html=(date='2026-09-21',ids=[11,22,33])=>`<select id="forbiddenLimitedDate"><option value="2026-12-01">Future</option><option value="${date}">Current</option><option value="2026-05-18">Old</option></select>`+['forbidden','limited','semi_limited'].map((s,i)=>`<div id="list_${s}"><h4><span class="mai">1 Card(s)</span></h4>Status Updated ${date.slice(5,7)}/${date.slice(8)}/${date.slice(0,4)}<input class="link_value" value="/yugiohdb/card_search.action?cid=${ids[i]}"></div>`).join('');
test('Banlist : statut 0/1/2 par identifiant officiel, jamais une liste future',()=>{
  assert.deepEqual(listDates(html(),'2026-10-04'),{effectiveDate:'2026-09-21',nextEffectiveDate:'2026-12-01'});
  assert.deepEqual(parseBanlist(html(),'2026-09-21'),{11:0,22:1,33:2});
  assert.throws(()=>parseBanlist(html(),'2026-05-18'),/Date/);
  assert.throws(()=>parseBanlist(html().replace('1 Card(s)','2 Card(s)'),'2026-09-21'),/nombre/);
  assert.throws(()=>parseBanlist(html().replace('id="list_limited"','id="absent"'),'2026-09-21'),/section/);
  assert.throws(()=>parseBanlist(html('2026-09-21',[11,11,33]),'2026-09-21'),/dupliqué/);
});
test('Banlist : mise en cache, actualisation complète et panne sans perte de données',async()=>{
  const cache=await mkdtemp(path.join(os.tmpdir(),'atelier-banlist-'));
  let clock=Date.parse('2026-10-04T12:00:00Z'),calls=0,fail=false,ids=[11,22,33];
  const fetcher=async url=>{calls++;if(fail)throw Error('Hors ligne');return new Response(html('2026-09-21',ids));};
  const service=createBanlist({cache,fetcher,now:()=>clock});
  const [a,b]=await Promise.all([service.get(),service.get(true)]);
  assert.equal(calls,3,"dates, liste en vigueur et prochaine liste");assert.deepEqual(a,b);assert.equal(a.available,true);
  await service.get(true);assert.equal(calls,3);
  clock+=31000;ids=[44,55,66];
  const fresh=await service.get(true);assert.equal(fresh.byKonami[11],undefined);assert.equal(fresh.byKonami[44],0);
  const disk=await readFile(path.join(cache,'banlist-tcg-v1.json'),'utf8');
  clock+=86400000;fail=true;
  const offline=await service.get();assert.equal(offline.stale,true);assert.equal(offline.byKonami[44],0);assert.match(offline.error,/Hors ligne/);
  assert.equal(await readFile(path.join(cache,'banlist-tcg-v1.json'),'utf8'),disk);
  const restarted=await createBanlist({cache,fetcher,now:()=>clock}).get();assert.equal(restarted.available,true);assert.equal(restarted.byKonami[66],2);
});
test('Banlist : première panne ne signifie pas que toutes les cartes sont libres',async()=>{
  const cache=await mkdtemp(path.join(os.tmpdir(),'atelier-banlist-empty-'));
  const service=createBanlist({cache,fetcher:async()=>new Response('Maintenance',{status:503})});
  const value=await service.get();assert.equal(value.available,false);assert.equal(value.byKonami,undefined);assert.match(value.error,/503/);
});
test('Banlist : la prochaine liste publiée est lue pour l’aperçu, sans remplacer la liste en vigueur',async()=>{
  const cache=await mkdtemp(path.join(os.tmpdir(),'atelier-banlist-next-'));
  const fetcher=async url=>new Response(url.includes('2026-12-01')?html('2026-12-01',[77,88,99]):html('2026-09-21',[11,22,33]));
  const value=await createBanlist({cache,fetcher,now:()=>Date.parse('2026-10-04T12:00:00Z')}).get();
  assert.deepEqual(value.byKonami,{11:0,22:1,33:2});
  assert.deepEqual(value.upcoming,{effectiveDate:'2026-12-01',byKonami:{77:0,88:1,99:2}});
  const broken=await createBanlist({cache:await mkdtemp(path.join(os.tmpdir(),'atelier-banlist-bad-')),fetcher:async url=>new Response(url.includes('2026-12-01')?'vide':html()),now:()=>Date.parse('2026-10-04T12:00:00Z')}).get();
  assert.equal(broken.upcoming,null);assert.match(broken.upcomingError,/Prochaine liste/);assert.equal(broken.byKonami[11],0);
});
