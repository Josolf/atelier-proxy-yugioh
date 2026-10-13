import { cp, mkdir, readFile, readdir, writeFile, stat, mkdtemp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const output = path.join(root, 'output');
await mkdir(path.join(root, 'tmp'), {recursive:true});
await mkdir(output, {recursive:true});
const stage = await mkdtemp(path.join(root, 'tmp', 'portable-backup-'));
const app = path.join(stage, 'Atelier Proxy');
await mkdir(app);
const included = ['dist','public','src','server','lib','data','desktop','tests','scripts','node_modules','.local',
  'Atelier Proxy.exe','Demarrer.cmd','Demarrer portable.cmd','README.md','package.json','package-lock.json','vite.config.ts','index.html'];
for (const item of included) {
  await cp(path.join(root,item),path.join(app,item),{recursive:true});
}
await mkdir(path.join(app,'.cache'),{recursive:true});
for (const item of ['images','artwork-sources','catalog-v3.json','official-fr-v1.json','yugipedia-fr-v1.json','ignis-fr-catalog.cdb','banlist-tcg-v1.json']) {
  try { await cp(path.join(root,'.cache',item),path.join(app,'.cache',item),{recursive:true}); }
  catch(e) { if(e.code!=='ENOENT') throw e; }
}
await mkdir(path.join(app,'runtime'));
await cp(process.execPath,path.join(app,'runtime','node.exe'));
await writeFile(path.join(app,'Ouvrir Atelier Proxy.cmd'), '@echo off\r\nsetlocal\r\ncd /d "%~dp0"\r\nset "PATH=%~dp0runtime;%PATH%"\r\nstart "" "%~dp0Atelier Proxy.exe"\r\n');
const decks = (await readdir(path.join(app,'.local','decks'))).filter(f=>f.endsWith('.json'));
await writeFile(path.join(app,'LIRE-MOI-SAUVEGARDE.txt'), `ATELIER PROXY - SAUVEGARDE PORTABLE WINDOWS x64\r\n\r\nSauvegarde du 4 octobre 2026. ${decks.length} decks enregistres inclus.\r\n\r\n1. Extraire entierement le ZIP dans un dossier accessible en ecriture.\r\n2. Ouvrir le dossier Atelier Proxy.\r\n3. Lancer Ouvrir Atelier Proxy.cmd (fenetre de l'application).\r\n4. En cas de probleme, Demarrer portable.cmd affiche les diagnostics.\r\n   Avec ce lanceur de secours, garder la console ouverte et ouvrir http://localhost:3000.\r\n\r\nNode.js et les dependances sont inclus : pas besoin de Codex ni d'installer Node.\r\nChrome ou Edge doit etre disponible. Internet sert aux nouvelles cartes et images.\r\nLes decks sont dans .local/decks ; les fichiers de travail et reglages du navigateur\r\nnon enregistres dans la bibliotheque ne font pas partie de cette archive.\r\nLes illustrations deja telechargees et le catalogue sont inclus dans .cache.\r\nLes sources et ressources de compilation sont incluses pour restaurer le projet.\r\nLe ZIP contient vos decks personnels : conservez-le comme sauvegarde privee.\r\n\r\nNe pas executer l'application directement depuis le ZIP. Fermer un ancien\r\nserveur Atelier Proxy avant de lancer une seconde copie sur le meme PC.\r\n`);
async function walk(dir, prefix='') {
  const files=[];
  for(const entry of await readdir(dir,{withFileTypes:true})) {
    const rel=prefix+entry.name;
    if(entry.isDirectory())files.push(...await walk(path.join(dir,entry.name),rel+'/'));
    else if(entry.isFile())files.push(rel);
  }
  return files;
}
const hashes={};
for(const file of await walk(app))hashes[file]=createHash('sha256').update(await readFile(path.join(app,file))).digest('hex');
await writeFile(path.join(app,'backup-manifest.json'),JSON.stringify({date:'2026-10-04',node:process.version,platform:process.platform,arch:process.arch,decks:decks.length,files:hashes},null,2));
const zip=path.join(output,`Atelier-Proxy-Backup-2026-10-04-${Date.now()}.zip`);
console.log('Staged',Object.keys(hashes).length,'files;',decks.length,'decks. Compressing…');
async function command(args){await new Promise((resolve,reject)=>{
  const p=spawn('tar',args,{stdio:'inherit',windowsHide:true});
  p.once('error',reject);p.once('exit',code=>code===0?resolve():reject(Error('tar exit '+code)));
});}
await command(['--format','zip','-cf',zip,'-C',stage,'Atelier Proxy']);
const check=await mkdtemp(path.join(root,'tmp','portable-verify-'));
await command(['-xf',zip,'-C',check]);
for(const [file,hash] of Object.entries(hashes)) {
  const actual=createHash('sha256').update(await readFile(path.join(check,'Atelier Proxy',file))).digest('hex');
  if(actual!==hash)throw Error('Archive verification failed: '+file);
}
console.log(JSON.stringify({zip,bytes:(await stat(zip)).size,verifiedFiles:Object.keys(hashes).length,decks:decks.length,extracted:path.join(check,'Atelier Proxy')}));
