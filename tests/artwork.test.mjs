import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {betterResolution,sameArtwork} from '../src/artwork-quality.mjs';
import {artworkCandidates,validArtworkUrl,artworkSources} from '../server/artwork-sources.mjs';
test('Illustrations : résolution supérieure uniquement, aucun changement de proportions',()=>{
 const base={width:624,height:624};
 assert.equal(betterResolution(base,{width:1024,height:1024}),true);
 assert.equal(betterResolution(base,{width:512,height:512}),false);
 assert.equal(betterResolution(base,{width:1024,height:768}),false);
 assert.equal(betterResolution(base,{width:16000,height:16000}),false);
 assert.equal(betterResolution({width:624,height:900},{width:1024,height:1477}),true);
});
test('Illustrations : autres dessins, translations et différences locales rejetés',()=>{
 const a=new Uint8Array(48*48*4);
 for(let y=0;y<48;y++)for(let x=0;x<48;x++)a.set([(x*17+y*13)%256,(x*11)%256,(y*9)%256,255],(y*48+x)*4);
 assert.equal(sameArtwork(a,a.slice()),true);
 const shifted=a.slice();for(let y=0;y<48;y++)for(let x=0;x<48;x++)shifted.set(a.slice((y*48+(x+4)%48)*4,(y*48+(x+4)%48)*4+4),(y*48+x)*4);
 assert.equal(sameArtwork(a,shifted),false);
 const changed=a.slice();for(let y=0;y<8;y++)for(let x=0;x<8;x++)changed.set([255,255,255,255],(y*48+x)*4);
 assert.equal(sameArtwork(a,changed),false);
});
const info={title:'File:Example-MADU-EN-VG-artwork.png',imageinfo:[{url:'https://ms.yugipedia.com/a/image.png',width:1024,height:1024,size:1000}]};
test('Sources : URL contrôlées, scans de cartes et images excessives exclus',()=>{
 assert.equal(validArtworkUrl('https://ms.yugipedia.com/a.png'),true);
 for(const url of ['http://ms.yugipedia.com/a','https://localhost/a','https://ms.yugipedia.com.evil.test/a'])assert.equal(validArtworkUrl(url),false);
 assert.equal(artworkCandidates({one:info}).length,1);
 assert.equal(artworkCandidates({one:{...info,title:'File:Example-full-card.png'}}).length,0);
 assert.equal(artworkCandidates({one:{...info,imageinfo:[{...info.imageinfo[0],width:99999}]}}).length,0);
});
test('Sources : cache disque, délai de renouvellement et repli en cas de panne',async()=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'atelier-art-test-'));
 let calls=0,time=0,offline=false;
 const fetcher=async url=>{calls++;if(offline)throw Error('offline');return new Response(JSON.stringify({query:{pages:{one:url.includes('prop=imageinfo')?info:{images:[{title:info.title}]}}}}));};
 try{
  const source=artworkSources({directory,fetcher,now:()=>time});
  const card={id:1,name_en:'Example'};
  assert.equal((await source.discover(card)).candidates.length,1);
  await source.discover(card);assert.equal(calls,2);
  const restored=artworkSources({directory,fetcher,now:()=>time});
  await restored.discover(card);assert.equal(calls,2);
  time=8*86400000;offline=true;
  const fallback=await restored.discover(card);assert.equal(fallback.candidates.length,1);assert.ok(fallback.notice);
  await restored.discover(card);assert.equal(calls,3);
 }finally{await rm(directory,{recursive:true,force:true});}
});
