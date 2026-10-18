import {load} from 'cheerio';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {atomicJson} from './catalog-sources.mjs';

export const BANLIST_URL='https://www.db.yugioh-card.com/yugiohdb/forbidden_limited.action?request_locale=en';
const today=now=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
export function listDates(html,day) {
  const $=load(html);
  const dates=$('#forbiddenLimitedDate option').map((_,e)=>$(e).attr('value')).get().filter(v=>/^\d{4}-\d{2}-\d{2}$/.test(v)).sort();
  const effectiveDate=dates.filter(d=>d<=day).at(-1);
  if(!effectiveDate)throw Error('Date de banlist applicable introuvable.');
  return {effectiveDate,nextEffectiveDate:dates.find(d=>d>day)||null};
}
export function parseBanlist(html,effectiveDate) {
  const $=load(html),byKonami={};
  for(const [section,status] of [['forbidden',0],['limited',1],['semi_limited',2]]) {
    const block=$('#list_'+section);
    if(block.length!==1)throw Error('Banlist incomplète : section absente.');
    const count=block.find('h4 .mai').first().text().match(/^(\d+) Card\(s\)$/);
    const date=block.text().match(/Status Updated\s+(\d{2})\/(\d{2})\/(\d{4})/);
    if(!date||`${date[3]}-${date[1]}-${date[2]}`!==effectiveDate)throw Error('Date de banlist incohérente.');
    const links=block.find('.link_value').toArray();
    if(!count||Number(count[1])!==links.length)throw Error('Banlist incomplète : nombre de cartes incohérent.');
    for(const link of links) {
      const id=Number(new URL($(link).attr('value'),BANLIST_URL).searchParams.get('cid'));
      if(!Number.isSafeInteger(id)||id<=0||Object.hasOwn(byKonami,id))throw Error('Identifiant de banlist invalide ou dupliqué.');
      byKonami[id]=status;
    }
  }
  if(!Object.keys(byKonami).length)throw Error('Banlist vide.');
  return byKonami;
}
export function createBanlist({cache,fetcher=fetch,now=Date.now}={}) {
  const file=path.join(cache,'banlist-tcg-v1.json');
  let saved,pending,error='',lastAttempt=-Infinity,nextRetry=0;
  const initial=readFile(file,'utf8').then(s=>{
    const v=JSON.parse(s);
    if(v.version===1&&/^\d{4}-\d{2}-\d{2}$/.test(v.effectiveDate)&&v.effectiveDate<=today(now())&&Number.isFinite(v.checkedAt)&&v.byKonami&&Object.keys(v.byKonami).length&&Object.entries(v.byKonami).every(([id,n])=>/^\d+$/.test(id)&&[0,1,2].includes(n)))saved=v;
  }).catch(()=>{});
  async function html(url){const r=await fetcher(url,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(`Source Konami indisponible (${r.status}).`);const text=await r.text();if(text.length>5000000)throw Error('Réponse de banlist trop volumineuse.');return text;}
  function view(){return {...saved,available:!!saved,error,stale:!!error||!saved||now()-saved.checkedAt>=86400000,format:'TCG Advanced',sourceUrl:BANLIST_URL};}
  async function get(force=false) {
    await initial;
    if(pending)return pending;
    const day=today(now());
    const due=!saved||now()-saved.checkedAt>=86400000||(saved.nextEffectiveDate&&saved.nextEffectiveDate<=day);
    if((!force&&!due)||now()<nextRetry||now()-lastAttempt<30000)return view();
    lastAttempt=now();
    pending=(async()=>{
      try {
        const dates=listDates(await html(BANLIST_URL),day);
        const byKonami=parseBanlist(await html(BANLIST_URL+'&forbiddenLimitedDate='+dates.effectiveDate),dates.effectiveDate);
        if(saved && dates.effectiveDate<saved.effectiveDate)throw Error('La source renvoie une ancienne banlist : dernière version conservée.');
        // A published list with a future date is previewed, never applied early.
        // Its failure keeps the current list usable.
        let upcoming=null,upcomingError='';
        if(dates.nextEffectiveDate)
          try{upcoming={effectiveDate:dates.nextEffectiveDate,byKonami:parseBanlist(await html(BANLIST_URL+'&forbiddenLimitedDate='+dates.nextEffectiveDate),dates.nextEffectiveDate)};}
          catch(e){upcomingError='Prochaine liste illisible pour l’instant : '+e.message;}
        const value={version:1,...dates,byKonami,upcoming,upcomingError,checkedAt:now()};
        await atomicJson(file,value);saved=value;error='';nextRetry=0;
      }catch(e){error=e.message;nextRetry=now()+60000;}
      finally{pending=undefined;}
      return view();
    })();
    return pending;
  }
  return {get};
}
