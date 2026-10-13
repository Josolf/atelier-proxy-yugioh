// Diagnostic only: reads the catalog and cached originals, never edits decks.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {mergeCatalog} from '../server/catalog-merge.mjs';
import {artworkSources} from '../server/artwork-sources.mjs';
import {betterResolution,sameArtwork} from '../src/artwork-quality.mjs';
const cards=mergeCatalog(JSON.parse(await readFile('.cache/catalog-v3.json','utf8')),[]);
const wanted=[42410161,3410461,89631139,46986414,14558127,16178681,83764719,44095762,84013237,44508094,23995346,38342335,38033121,74677422,70903634,53129443,12580477,40640057,86066372,27204311,23434538,14532163,70342110,10000000];
const service=artworkSources({directory:'.cache/artwork-sources'});
const browser=await chromium.launch({channel:'chrome',headless:true});
const results=[];
try {
 const page=await browser.newPage();
 async function inspect(bytes){return page.evaluate(async url=>{
  const image=new Image();image.src=url;await image.decode();
  const c=document.createElement('canvas');c.width=c.height=48;const ctx=c.getContext('2d');ctx.drawImage(image,0,0,48,48);
  return {width:image.naturalWidth,height:image.naturalHeight,pixels:Array.from(ctx.getImageData(0,0,48,48).data)};
 },'data:image/'+(bytes[0]===255?'jpeg':'png')+';base64,'+bytes.toString('base64'));}
 for(const id of wanted){
  const card=cards.find(c=>c.id===id);if(!card)continue;
  const artId=card.card_images[0].id;
  let original;
  try{original=await readFile(`.cache/images/art-${artId}.jpg`);}catch{
   const r=await fetch(`https://images.ygoprodeck.com/images/cards_cropped/${artId}.jpg`,{signal:AbortSignal.timeout(15000)});
   if(!r.ok){console.log('Missing original',card.name_en);continue;}original=Buffer.from(await r.arrayBuffer());
   await new Promise(r=>setTimeout(r,300));
  }
  const base=await inspect(original);
  const discovered=await service.discover(card);
  const result={id,name:card.name,name_en:card.name_en,base:{width:base.width,height:base.height},notice:discovered.notice,candidates:[],selected:'YGOPRODeck'};
  for(const candidate of discovered.candidates){
   const item={title:candidate.title,width:candidate.width,height:candidate.height,url:candidate.url,resolutionPass:betterResolution(base,candidate)};
   if(item.resolutionPass){try{
     const alt=await inspect(await service.image(card,candidate.id));
     item.visualPass=sameArtwork(base.pixels,alt.pixels);
     if(item.visualPass && betterResolution(base,alt))result.selected=candidate.title;
   }catch(e){item.error=e.message;}}
   result.candidates.push(item);
  }
  results.push(result);console.log(JSON.stringify(result));
 }
 await mkdir('tmp/qa',{recursive:true});await writeFile('tmp/qa/artwork-audit.json',JSON.stringify(results,null,2));
 console.log('TOTAL',results.length,'UPGRADES',results.filter(r=>r.selected!=='YGOPRODeck').length);
}finally{await browser.close();}
