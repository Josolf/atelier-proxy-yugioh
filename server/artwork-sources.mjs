import path from 'node:path';
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { markUsed } from './maintenance.mjs';

const DAY = 86400000;
export function validArtworkUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && u.hostname === 'ms.yugipedia.com' && !u.port && !u.username && !u.password;
  } catch { return false; }
}
export function artworkCandidates(pages) {
  return Object.values(pages || {}).flatMap(p => {
    const i = p.imageinfo?.[0];
    if (!/-artwork(?:-\d+)?\.(?:png|jpe?g)$/i.test(p.title || '') || !i ||
        !validArtworkUrl(i.url) || !Number.isInteger(i.width) || !Number.isInteger(i.height) ||
        i.width < 1 || i.height < 1 || i.width > 8192 || i.height > 8192 ||
        i.width * i.height > 24000000 || !Number.isFinite(i.size) || i.size > 12000000) return [];
    return [{ url: i.url, width: i.width, height: i.height, title: p.title,
      id: createHash('sha256').update(i.url).digest('hex'), source: 'Yugipedia' }];
  }).sort((a,b) => b.width*b.height-a.width*a.height).slice(0, 12);
}

export function artworkSources({ directory, fetcher = fetch, now = Date.now }) {
  const pending = new Map();
  let queue = Promise.resolve();
  const memory = new Map();
  async function limited(url) {
    const job = queue.then(async () => {
      const response = await fetcher(url, { signal: AbortSignal.timeout(10000), redirect:'error', headers: { 'User-Agent': 'AtelierProxy/1.0 (local card artwork lookup)' } });
      if (!response.ok) throw new Error('Source alternative indisponible.');
      const reader = response.body.getReader();
      const chunks = []; let size = 0;
      while (true) {
        const {value, done} = await reader.read(); if (done) break;
        size += value.length;
        if (size > 12000000) { await reader.cancel(); throw new Error('Image trop volumineuse.'); }
        chunks.push(value);
      }
      return Buffer.concat(chunks);
    });
    queue = job.catch(()=>{}).then(()=>new Promise(r=>setTimeout(r,300)));
    return job;
  }
  async function api(params) {
    const bytes = await limited('https://yugipedia.com/api.php?' + new URLSearchParams({action:'query', format:'json', ...params}));
    const body = JSON.parse(bytes.toString());
    if (body.error || !body.query) throw new Error('Réponse de source invalide.');
    return body;
  }
  async function save(file, value) {
    await mkdir(directory, {recursive:true});
    const temp = file + '.' + crypto.randomUUID() + '.tmp';
    await writeFile(temp, value); await rename(temp, file);
  }
  async function discover(card) {
    const key = String(card.id);
    if (pending.has(key)) return pending.get(key);
    const job = (async () => {
      const file = path.join(directory, key + '.json');
      let cached = memory.get(key);
      if (!cached) { try { cached=JSON.parse(await readFile(file,'utf8')); } catch {} }
      if (cached && now() < cached.nextCheck) return cached;
      try {
        // Only the catalog's canonical English title is used, never a supplied URL.
        if (!card.name_en) return { candidates: [], notice: 'Nom anglais fiable indisponible : source habituelle conservée.' };
        const names = [];
        let continuation = {};
        for (let page = 0; page < 3; page++) {
          const body = await api({titles:card.name_en, prop:'images', imlimit:'500', redirects:'1', ...continuation});
          for (const p of Object.values(body.query.pages || {}))
            for (const image of p.images || []) if (/-artwork(?:-\d+)?\.(?:png|jpe?g)$/i.test(image.title)) names.push(image.title);
          if (!body.continue) break;
          continuation = body.continue;
        }
        let candidates = [];
        if (names.length) {
          const body = await api({titles:[...new Set(names)].slice(0,50).join('|'), prop:'imageinfo', iiprop:'url|size'});
          candidates = artworkCandidates(body.query.pages);
        }
        const result = { candidates, nextCheck:now()+7*DAY };
        await save(file,JSON.stringify(result)); memory.set(key,result); return result;
      } catch {
        const result = { candidates: cached?.candidates || [], nextCheck:now()+3600000, notice:'Source alternative indisponible ; illustration habituelle conservée si nécessaire.' };
        memory.set(key,result); return result;
      }
    })();
    pending.set(key,job);
    try { return await job; } finally { pending.delete(key); }
  }
  async function image(card, id) {
    const result = await discover(card);
    const candidate = result.candidates.find(c=>c.id===id);
    if (!candidate || !validArtworkUrl(candidate.url)) throw new Error('Illustration alternative inconnue.');
    const file = path.join(directory,id+'.image');
    try { const bytes = await readFile(file); markUsed(file); return bytes; } catch {}
    const bytes = await limited(candidate.url);
    if (!(bytes[0]===0xff && bytes[1]===0xd8) && bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a') throw new Error('Image alternative invalide.');
    await save(file,bytes); return bytes;
  }
  return {discover,image};
}
