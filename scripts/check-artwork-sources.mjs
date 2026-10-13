import {artworkSources} from '../server/artwork-sources.mjs';
const service=artworkSources({directory:'.cache/artwork-sources'});
for(const card of [{id:89631139,name_en:'Blue-Eyes White Dragon'},{id:16178681,name_en:'Odd-Eyes Pendulum Dragon'},{id:14558127,name_en:'Ash Blossom & Joyous Spring'}]) {
 const result=await service.discover(card);
 console.log(card.name_en,JSON.stringify(result.candidates.map(c=>({title:c.title,width:c.width,height:c.height}))),result.notice || 'OK');
}
