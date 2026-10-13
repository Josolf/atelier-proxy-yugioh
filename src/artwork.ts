import {betterResolution,sameArtwork} from './artwork-quality.mjs';
const selections = new Map<string,Promise<any>>();
function sample(img:HTMLImageElement) {
  const canvas=document.createElement('canvas'); canvas.width=48;canvas.height=48;
  const ctx=canvas.getContext('2d')!;
  ctx.drawImage(img,0,0,48,48);
  return ctx.getImageData(0,0,48,48).data;
}
export function chooseArtwork(entry:any, load:(url:string)=>Promise<HTMLImageElement>) {
  const key=`${entry.card.id}:${entry.artId}:${entry.artSource || 'auto'}`;
  if(selections.has(key)) return selections.get(key)!;
  const promise=(async()=>{
    const original=await load(`/api/images/${entry.artId}`);
    const fallback={image:original, source:'YGOPRODeck', note:'Source habituelle conservée : aucune amélioration compatible trouvée.'};
    if(entry.artSource==='original') return {...fallback,note:'Source habituelle sélectionnée.'};
    try {
      const response=await fetch(`/api/artwork/${entry.card.id}`,{signal:AbortSignal.timeout(35000)});
      if(!response.ok) throw new Error();
      const body=await response.json();
      const base={width:original.naturalWidth,height:original.naturalHeight};
      const candidates=(body.candidates || []).filter((c:any)=>betterResolution(base,c)).sort((a:any,b:any)=>b.width*b.height-a.width*a.height);
      const reference=sample(original);
      for(const c of candidates.slice(0,6)) {
        try {
          if(!c.url.startsWith(`/api/artwork/${entry.card.id}/`)) continue;
          const image=await load(c.url);
          if(!betterResolution(base,{width:image.naturalWidth,height:image.naturalHeight}) || !sameArtwork(reference,sample(image))) continue;
          return {image,source:c.source,note:'Résolution supérieure ; cadrage et ressemblance vérifiés automatiquement.'};
        } catch { /* Try the next verified catalog candidate. */ }
      }
      return {...fallback,note:body.notice || fallback.note};
    } catch { return {...fallback,note:'Recherche alternative indisponible ; source habituelle conservée.'}; }
  })();
  selections.set(key,promise);
  promise.catch(()=>selections.delete(key));
  while(selections.size>32) selections.delete(selections.keys().next().value!);
  return promise;
}
