import {load} from 'cheerio';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {atomicJson} from './catalog-sources.mjs';
import {politeQueue} from './polite-queue.mjs';
import {normalizeCardText} from '../src/card-text.mjs';
import {looksEnglish} from '../src/domain.mjs';

export function parseYugipedia(html,card) {
  const $=load(html);
  $('br').replaceWith('\n');
  $('sup.reference,script,style').remove();
  const password=$('tr').filter((_,el)=>$(el).children('th').text().trim()==='Password').first().children('td').text().trim();
  if(!/^\d{1,8}$/.test(password)||Number(password)!==card.id)throw Error('Identifiant Yugipedia différent.');
  const row=$('tr').filter((_,el)=>$(el).children('th').text().trim()==='French' && $(el).children('td').find('[lang="fr"]').length>=2).first();
  const cells=row.children('td');
  const tidy=node=>normalizeCardText(node.text()).replace(/\u00a0/g,' ').trim();
  const name=tidy(cells.eq(0)),body=cells.eq(1);
  let desc=tidy(body),pend_desc,monster_desc;
  if(card.frameType?.includes('pendulum')) {
    const effect=label=>tidy(body.find('dt').filter((_,el)=>tidy($(el))===label).next('dd'));
    pend_desc=effect('Effet Pendule');monster_desc=effect('Effet de Monstre');
    if(!pend_desc||!monster_desc||looksEnglish(pend_desc)||looksEnglish(monster_desc))throw Error('Effets Pendule français incomplets.');
    desc=`[ Effet Pendule ]\n${pend_desc}\n\n[ Effet de Monstre ]\n${monster_desc}`;
  }
  if(!name||!desc||looksEnglish(desc))throw Error('Fiche française Yugipedia absente ou incomplète.');
  return {id:card.id,name,desc,pend_desc,monster_desc,textSource:'Yugipedia FR',textSourceUrl:`https://yugipedia.com/wiki/${card.id}`,updatedAt:Date.now()};
}

export function yugipediaFrench(cache,fetcher=fetch,now=Date.now) {
  const file=path.join(cache,'yugipedia-fr-v1.json');
  const texts=new Map(),failed=new Map(),pending=new Map();
  const queue=politeQueue();
  let unavailableUntil=0;
  const init=readFile(file,'utf8').then(v=>{for(const t of JSON.parse(v).cards||[])texts.set(t.id,t);}).catch(()=>{});
  return {
    async entries(){await init;return [...texts.values()];},
    async resolve(card,{force=false,background=false,skip}={}) {
      await init;
      const saved=texts.get(card.id);
      if(!force&&saved&&now()-saved.updatedAt<86400000)return saved;
      if(unavailableUntil>now()||(!force&&(failed.get(card.id)||0)>now()))return saved;
      if(pending.has(card.id)){
        const waiting=pending.get(card.id);
        if(!background)waiting.promote();
        return waiting.promise;
      }
      const {promise:job,promote}=queue.run(async()=>{
        if(unavailableUntil>now())return saved;
        try {
          const url=`https://yugipedia.com/api.php?action=parse&page=${card.id}&prop=text&format=json&redirects=1`;
          const response=await fetcher(url,{signal:AbortSignal.timeout(12000),headers:{'User-Agent':'AtelierProxy/1.0 (local personal deck application)'}});
          if(!response.ok){if(response.status===429||response.status>=500)unavailableUntil=now()+60000;throw Error('Yugipedia indisponible.');}
          const value=await response.json();
          if(!value.parse?.text?.['*'])throw Error('Fiche Yugipedia absente.');
          const text={...parseYugipedia(value.parse.text['*'],card),updatedAt:now()};
          texts.set(card.id,text);await atomicJson(file,{cards:[...texts.values()]});return text;
        }catch(error){if(['TypeError','TimeoutError','AbortError'].includes(error.name))unavailableUntil=now()+60000;failed.set(card.id,now()+5*60000);return saved;}
      },{background,skip,fallback:saved});
      pending.set(card.id,{promise:job,promote});
      try{return await job;}finally{pending.delete(card.id);}
    }
  };
}
