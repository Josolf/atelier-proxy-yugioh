// Browser-only fixtures; does not read or modify the user's decks.
import {chromium} from '@playwright/test';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
const bundle=await build({entryPoints:['src/artwork.ts'],bundle:true,write:false,format:'iife',globalName:'ArtTest'});
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const page=await browser.newPage();
 await page.route('http://artwork.test/**',route=>route.request().url().includes('/api/artwork/')
  ? route.fulfill({json:{candidates:[{width:1024,height:1024,source:'Test HD',url:`/api/artwork/${route.request().url().split('/').pop()}/test-image`}]}})
  : route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto('http://artwork.test/');
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 const result=await page.evaluate(async()=>{
   async function image(size,wrong=false) {
     const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d');
     const gradient=ctx.createLinearGradient(0,0,size,size);gradient.addColorStop(0,wrong?'red':'#225588');gradient.addColorStop(1,wrong?'yellow':'#eeeedd');ctx.fillStyle=gradient;ctx.fillRect(0,0,size,size);
     const img=new Image();img.src=c.toDataURL();await img.decode();return img;
   }
   const base=await image(624),hd=await image(1024),wrong=await image(1024,true);
   const entry=id=>({card:{id},artId:id});
   const a=await ArtTest.chooseArtwork(entry(1),async url=>url.includes('/api/images/')?base:hd);
   const b=await ArtTest.chooseArtwork(entry(2),async url=>url.includes('/api/images/')?base:wrong);
   let remote=false;
   const c=await ArtTest.chooseArtwork({...entry(3),artSource:'original'},async url=>{remote ||= !url.includes('/api/images/');return base;});
   const d=await ArtTest.chooseArtwork(entry(4),async url=>{if(!url.includes('/api/images/'))throw Error('offline');return base;});
   return {hd:a.image.naturalWidth,rejected:b.image.naturalWidth,original:c.image.naturalWidth,remote,fallback:d.image.naturalWidth};
 });
 assert.deepEqual(result,{hd:1024,rejected:624,original:624,remote:false,fallback:624});
 console.log('PASS: higher-resolution aligned fixture selected; other artwork rejected; original mode and network fallback preserved.');
} finally {await browser.close();}
