import test from 'node:test';
import assert from 'node:assert/strict';
import UPNGModule from '@pdf-lib/upng';
import { PDFDocument, PDFName, decodePDFRawStream } from 'pdf-lib';
import { createCombinedPdf } from '../src/multi-deck.mjs';
import { embedCardImage } from '../src/pdf-images.mjs';
import { edgeBleedPatches } from '../src/domain.mjs';
const UPNG = UPNGModule.default || UPNGModule;
const w = 128, h = 192;
const pixels = new Uint8Array(w*h*4);
for (let i=0; i<pixels.length; i+=4) pixels.set([(i/4)%251, (i/16)%253, 53, 255], i);
const bytes = new Uint8Array(UPNG.encode([pixels.buffer], w, h, 0));
test('PDF: les bandes de fond perdu conservent les pixels source, deux rotations', async () => {
  const doc = await PDFDocument.create();
  const embedded = await embedCardImage(doc, bytes, true);
  for (const rotation of [0,180]) {
    for (const {source} of edgeBleedPatches({x:0,y:0,width:59,height:86},1,rotation)) {
      const patch = await embedded.patch(source, rotation);
      assert.ok(patch.width*patch.height < .1);
      await patch.image.embed();
      const rgb = decodePDFRawStream(doc.context.lookup(patch.image.ref)).decode();
      const px=Math.round(patch.u*w), py=Math.round(patch.v*h);
      for(let y=0;y<patch.image.height;y++) for(let x=0;x<patch.image.width;x++) {
        const from=((py+y)*w+px+x)*4, to=(y*patch.image.width+x)*3;
        assert.deepEqual(Array.from(rgb.slice(to,to+3)), Array.from(pixels.slice(from,from+3)));
      }
    }
  }
});
test('PDF: une seule grande image pour des copies identiques sur plusieurs pages', async () => {
  const output = await createCombinedPdf([{entries:[{key:'x',quantity:10,card:{name:'X'}}]}], {bleedStyle:'edge'}, async entries => new Map(entries.map(e=>[e.key,{bytes:bytes.slice()}])));
  const doc = await PDFDocument.load(output);
  const objects = new Set();
  for(const page of doc.getPages()) for(const ref of page.node.Resources().lookup(PDFName.of('XObject')).values()) {
    const image=doc.context.lookup(ref);
    if(image.dict.get(PDFName.of('Width'))?.asNumber()===w && image.dict.get(PDFName.of('Height'))?.asNumber()===h) objects.add(ref.toString());
  }
  assert.equal(objects.size,1);
});
