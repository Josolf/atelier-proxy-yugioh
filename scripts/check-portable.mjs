import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const app=path.resolve(process.argv[2]);
const manifest=JSON.parse(await readFile(path.join(app,'backup-manifest.json'),'utf8'));
const port=3019;
const child=spawn(path.join(app,'runtime','node.exe'),[path.join(app,'server','index.mjs'),'--production'],{
 cwd:app,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,PORT:String(port),ATELIER_DATA_DIR:path.join(app,'.local','decks'),ATELIER_NO_BROWSER:'1'},
});
try {
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Portable startup timeout')),15000);
  child.once('error',e=>{clearTimeout(timer);reject(e);});
  child.once('exit',code=>{clearTimeout(timer);reject(Error('Portable exited '+code));});
  child.stdout.on('data',data=>{if(String(data).includes('http://localhost:'+port)){clearTimeout(timer);resolve();}});
 });
 const base='http://127.0.0.1:'+port;
 const health=await (await fetch(base+'/api/health')).json();
 if(health.app!=='atelier-proxy')throw Error('Unexpected server');
 const decks=await (await fetch(base+'/api/decks')).json();
 if(decks.length!==manifest.decks)throw Error('Missing backed-up decks');
 const html=await(await fetch(base)).text();
 if(!html.includes('/assets/index-'))throw Error('Missing compiled application');
 if(!(await fetch(base+'/asset/card-back-tcg.png')).ok)throw Error('Missing assets');
 console.log('PASS: extracted portable Node, production server, compiled UI, card assets and '+decks.length+' decks.');
}finally{
 child.kill();
}
