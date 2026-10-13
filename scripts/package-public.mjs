import {cp,mkdir,mkdtemp,readdir,readFile,writeFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import path from 'node:path';
const root=process.cwd();
const stage=await mkdtemp(path.join(root,'tmp','public-release-'));
const app=path.join(stage,'Atelier Proxy');
await mkdir(app);
// Allowlist only: never copy browser profiles, .local, .cache, output or test artifacts.
for(const item of ['dist','public','src','server','lib','data','node_modules','Atelier Proxy.exe','Demarrer portable.cmd','README.md','package.json','package-lock.json']) {
  await cp(path.join(root,item),path.join(app,item),{recursive:true,filter:source=>!path.relative(root,source).split(path.sep).some(p=>['.cache','.vite','.env','.git'].includes(p))});
}
await mkdir(path.join(app,'.local','decks'),{recursive:true});
await mkdir(path.join(app,'runtime'));
await cp(process.execPath,path.join(app,'runtime','node.exe'));
await writeFile(path.join(app,'Ouvrir Atelier Proxy.cmd'),'@echo off\r\nsetlocal\r\ncd /d "%~dp0"\r\nset "PATH=%~dp0runtime;%PATH%"\r\nstart "" "%~dp0Atelier Proxy.exe"\r\n');
await writeFile(path.join(app,'LIRE-MOI.txt'),`ATELIER PROXY - VERSION PARTAGEABLE WINDOWS x64\r\n\r\n1. Extraire ENTIEREMENT le ZIP dans un dossier accessible en ecriture.\r\n2. Lancer Ouvrir Atelier Proxy.cmd. Chrome ou Edge doit etre installe.\r\n3. Si besoin, Demarrer portable.cmd ouvre une console de diagnostic.\r\n\r\nNode.js et les dependances sont inclus. Aucune installation de Codex requise.\r\nConnexion Internet necessaire au premier chargement du catalogue et des images.\r\nCette distribution ne contient aucun deck personnel ni cache utilisateur.\r\nUn deck vide est cree au premier lancement. Vos futurs decks seront dans .local/decks.\r\nNe lancez pas deux copies simultanement sur le meme PC (port 3000).\r\nLes preferences du navigateur existant sur localhost:3000 ne sont pas effacees.\r\nLes ressources Yu-Gi-Oh! restent la propriete de leurs titulaires. Voir README.md et les mentions des ressources.\r\n`);
async function walk(dir,prefix=''){
  const result=[];
  for(const e of await readdir(dir,{withFileTypes:true})){
    const rel=prefix+e.name;
    if(e.isDirectory())result.push(...await walk(path.join(dir,e.name),rel+'/'));
    else if(e.isFile())result.push(rel);
  }
  return result;
}
const files=await walk(app);
if(files.some(f=>f.startsWith('.local/')||f.startsWith('.cache/')||/\.(log|zip|env)$/i.test(f)))throw Error('Unexpected private/cache file');
const hashes={};
async function parallel(items,fn){let next=0;await Promise.all(Array.from({length:16},async()=>{while(next<items.length){const item=items[next++];await fn(item);}}));}
await parallel(files,async f=>{hashes[f]=createHash('sha256').update(await readFile(path.join(app,f))).digest('hex');});
await writeFile(path.join(app,'backup-manifest.json'),JSON.stringify({date:new Date().toISOString(),distribution:'public',decks:0,files:hashes},null,2));
const zip=path.join(root,'output',`Atelier-Proxy-Public-${new Date().toISOString().slice(0,10)}-${Date.now()}.zip`);
async function tar(args){await new Promise((resolve,reject)=>{const p=spawn('tar',args,{stdio:'inherit',windowsHide:true});p.once('error',reject);p.once('exit',code=>code===0?resolve():reject(Error('tar '+code)));});}
console.log('Public staging complete:',files.length,'files, zero decks, no user cache.');
await tar(['--format','zip','-cf',zip,'-C',stage,'Atelier Proxy']);
const check=await mkdtemp(path.join(root,'tmp','public-verify-'));
await tar(['-xf',zip,'-C',check]);
const extracted=path.join(check,'Atelier Proxy');
await parallel(files,async f=>{if(createHash('sha256').update(await readFile(path.join(extracted,f))).digest('hex')!==hashes[f])throw Error('Integrity failure: '+f);});
console.log(JSON.stringify({zip,bytes:(await stat(zip)).size,files:files.length,decks:0,extracted}));
