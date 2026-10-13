import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createCombinedPdf } from '../src/multi-deck.mjs';
import { CARD_BACK_KEY } from '../src/domain.mjs';
const records = JSON.parse(await readFile('tmp/pdfs/lag-qa/manifest.json', 'utf8'));
const fronts = records.filter(r => r.page % 2 === 0);
const back = {bytes: await readFile(records.find(r => r.page % 2 === 1).path)};
const entries = fronts.map(r => ({key: r.key, quantity: 1, card: {name: r.key}, source: r.path}));
const bytes = await createCombinedPdf([{entries}], {dpi:1200, gap:3, bleed:1, bleedStyle:'edge', marks:true, trimHints:true, stripLines:true, duplex:true, flip:'long', name:'Decks regroupés'}, async sheet => {
  const map = new Map([[CARD_BACK_KEY, back]]);
  for (const entry of sheet) map.set(entry.key, {bytes: await readFile(entry.source)});
  return map;
});
await mkdir('output/pdf', {recursive:true});
await writeFile('output/pdf/decks-regroupes-optimise.pdf', bytes);
console.log('Optimized bytes:', bytes.length);
